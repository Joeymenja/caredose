"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess, homesFor } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { parseFields, readAnswers } from "@/lib/forms";
import type { FormState } from "@/components/action-form";

export async function saveTemplate(_: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await assertUser("manageTraining");
    const name = String(form.get("name") ?? "").trim();
    if (!name) return { error: "Name the form" };
    const fields = parseFields(String(form.get("fields") ?? "[]"));
    const appliesTo = form.get("appliesTo") === "HOUSE" ? "HOUSE" : "RESIDENT";
    const t = await db.formTemplate.create({ data: { name: name.slice(0, 140), description: String(form.get("description") ?? "").slice(0, 500), appliesTo, fields: JSON.stringify(fields), createdById: user.id } });
    id = t.id;
    await audit(user.id, "FORM_TEMPLATE_CREATED", "FormTemplate", t.id, { name, fields: fields.length });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
  revalidatePath("/forms");
  redirect(`/forms?created=${id}`);
}

export async function retireTemplate(id: string) {
  const user = await assertUser("manageTraining");
  await db.formTemplate.update({ where: { id }, data: { active: false } });
  await audit(user.id, "FORM_TEMPLATE_RETIRED", "FormTemplate", id);
  revalidatePath("/forms");
}

export async function submitForm(_: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await assertUser("notes");
    const t = await db.formTemplate.findUnique({ where: { id: String(form.get("templateId")) } });
    if (!t || !t.active) return { error: "That form is no longer in use" };
    const homeId = String(form.get("homeId"));
    if (!(await homesFor(user)).some((h) => h.id === homeId)) return { error: "Pick one of your houses" };
    const residentId = String(form.get("residentId") ?? "") || null;
    if (t.appliesTo === "RESIDENT" && !residentId) return { error: "Pick the resident" };
    if (residentId) await assertResidentAccess(user, residentId);
    const answers = readAnswers(parseFields(t.fields), form);
    const s = await db.formSubmission.create({ data: { templateId: t.id, homeId, residentId, data: JSON.stringify(answers), submittedById: user.id } });
    id = s.id;
    await audit(user.id, "FORM_SUBMITTED", "FormSubmission", s.id, { template: t.name, residentId });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
  revalidatePath("/forms");
  redirect(`/forms/entry/${id}?saved=1`);
}
