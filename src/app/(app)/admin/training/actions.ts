"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { TRAINING_KINDS } from "@/lib/training";
import type { FormState } from "@/components/action-form";

export async function addTraining(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageTraining");
    const d = z
      .object({
        userId: z.string().min(1, "Choose a staff member"),
        kind: z.enum(Object.keys(TRAINING_KINDS) as [string, ...string[]]),
        completedAt: z.string().min(8, "Enter the completion date"),
        expiresAt: z.string().optional(),
        note: z.string().trim().max(300).optional(),
      })
      .parse(Object.fromEntries(form));
    const completed = new Date(d.completedAt + "T12:00:00");
    if (completed > new Date()) return { error: "Completion date can't be in the future" };
    let expires: Date | null = d.expiresAt ? new Date(d.expiresAt + "T12:00:00") : null;
    const months = TRAINING_KINDS[d.kind].months;
    if (!expires && months) { expires = new Date(completed); expires.setMonth(expires.getMonth() + months); }
    const rec = await db.trainingRecord.create({ data: { userId: d.userId, kind: d.kind, completedAt: completed, expiresAt: expires, note: d.note ?? "", loggedById: user.id } });
    await audit(user.id, "TRAINING_LOGGED", "TrainingRecord", rec.id, d);
    revalidatePath("/", "layout");
    return { message: `Saved. ${expires ? `Good until ${expires.toLocaleDateString("en-US")}.` : ""}` };
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "Error" };
  }
}
