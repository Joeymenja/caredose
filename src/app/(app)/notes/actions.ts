"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

export async function addNote(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("notes");
    const body = String(form.get("body") ?? "").trim();
    if (!body) return { error: "Write a note first" };
    if (body.length > 2000) return { error: "Keep notes under 2000 characters" };
    const residentId = String(form.get("residentId") ?? "") || null;
    if (residentId) await assertResidentAccess(user, residentId);
    const priority = form.get("priority") === "HIGH" ? "HIGH" : "NORMAL";
    const note = await db.shiftNote.create({ data: { userId: user.id, residentId, priority, body } });
    await audit(user.id, "NOTE_ADDED", "ShiftNote", note.id, { residentId, priority });
    revalidatePath("/", "layout");
    return { message: "Note posted" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
}
