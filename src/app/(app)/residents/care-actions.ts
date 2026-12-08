"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { DOMAINS, careLevelFor, planFromScores } from "@/lib/assessment";
import { SHIFTS, currentShiftWindow } from "@/lib/schedule";
import type { FormState } from "@/components/action-form";

function errMsg(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid input";
  return e instanceof Error ? e.message : "Something went wrong";
}

export async function saveAssessment(_: FormState, form: FormData): Promise<FormState> {
  const residentId = String(form.get("residentId"));
  try {
    const user = await assertUser("manageResidents");
    const type = z.enum(["ADMISSION", "QUARTERLY", "CHANGE_OF_CONDITION"]).parse(form.get("type"));
    const scores: Record<string, number> = {};
    for (const d of DOMAINS) {
      const v = form.get(`d_${d.key}`);
      if (v === null) return { error: `Score "${d.label}"` };
      scores[d.key] = z.coerce.number().int().min(0).max(3).parse(v);
    }
    const total = Object.values(scores).reduce((a, b) => a + b, 0);
    const level = careLevelFor(total);
    const notes = String(form.get("notes") ?? "").trim();
    await db.$transaction(async (tx) => {
      const a = await tx.assessment.create({ data: { residentId, type, answers: JSON.stringify(scores), notes, totalScore: total, careLevel: level, userId: user.id } });
      await tx.resident.update({ where: { id: residentId }, data: { careLevel: level } });
      // A new assessment replaces the generated plan; old lines are ended, not deleted.
      await tx.carePlanItem.updateMany({ where: { residentId, active: true }, data: { active: false, endedAt: new Date() } });
      for (const item of planFromScores(scores)) await tx.carePlanItem.create({ data: { ...item, residentId } });
      await audit(user.id, "ASSESSMENT_SAVED", "Assessment", a.id, { type, total, level, scores }, tx);
    });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/residents/${residentId}/care-plan`);
}

export async function saveCarePlanItem(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageResidents");
    const id = String(form.get("id") ?? "");
    const residentId = String(form.get("residentId"));
    const d = z
      .object({
        domain: z.string().min(1),
        need: z.string().trim().min(1, "Describe the need").max(300),
        intervention: z.string().trim().min(1, "Describe what staff should do").max(600),
        frequency: z.enum(["EVERY_SHIFT", "DAILY", "WEEKLY", "AS_NEEDED"]),
      })
      .parse(Object.fromEntries(form));
    const shifts = form.getAll("shifts").map(String).filter((s) => SHIFTS.some((x) => x.key === s));
    if (!shifts.length) return { error: "Pick at least one shift" };
    const data = { ...d, shifts: shifts.join(",") };
    if (id) {
      await db.carePlanItem.update({ where: { id }, data });
      await audit(user.id, "CAREPLAN_ITEM_UPDATED", "CarePlanItem", id, data);
    } else {
      const it = await db.carePlanItem.create({ data: { ...data, residentId } });
      await audit(user.id, "CAREPLAN_ITEM_ADDED", "CarePlanItem", it.id, data);
    }
    revalidatePath(`/residents/${residentId}/care-plan`);
    return { message: "Saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function endCarePlanItem(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageResidents");
    const id = String(form.get("id"));
    const it = await db.carePlanItem.update({ where: { id }, data: { active: false, endedAt: new Date() } });
    await audit(user.id, "CAREPLAN_ITEM_ENDED", "CarePlanItem", id);
    revalidatePath(`/residents/${it.residentId}/care-plan`);
    return { message: "Removed from plan" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function chartAdl(input: { itemId: string; status: string; assist?: string; note?: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const user = await assertUser("administer");
    const status = z.enum(["DONE", "REFUSED", "NOT_NEEDED", "AWAY"]).parse(input.status);
    const assist = input.assist ? z.enum(["INDEPENDENT", "SETUP", "ONE_ASSIST", "TWO_ASSIST", "TOTAL"]).parse(input.assist) : null;
    if (status === "REFUSED" && !input.note?.trim()) return { ok: false, error: "Add a note about the refusal" };
    const item = await db.carePlanItem.findUnique({ where: { id: input.itemId } });
    if (!item || !item.active) return { ok: false, error: "This care plan item is no longer active" };
    const { shift, shiftDate } = currentShiftWindow();
    const existing = await db.adlEntry.findFirst({ where: { itemId: item.id, shift, shiftDate } });
    if (existing && item.frequency !== "AS_NEEDED") return { ok: false, error: "Already charted this shift" };
    const e = await db.adlEntry.create({
      data: { itemId: item.id, residentId: item.residentId, shift, shiftDate, status, assist, note: input.note?.trim() || null, userId: user.id },
    });
    await audit(user.id, "ADL_CHARTED", "AdlEntry", e.id, { item: item.domain, status, assist });
    revalidatePath("/charting", "layout");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: errMsg(e) };
  }
}
