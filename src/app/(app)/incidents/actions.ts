"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

function errMsg(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid input";
  return e instanceof Error ? e.message : "Something went wrong";
}

export async function fileIncident(_: FormState, form: FormData): Promise<FormState> {
  let id = "";
  try {
    const user = await assertUser("notes");
    const d = z
      .object({
        residentId: z.string().min(1, "Choose the resident"),
        type: z.enum(["FALL", "ELOPEMENT", "MED_ERROR", "INJURY", "BEHAVIOR", "SKIN", "OTHER"]),
        occurredAt: z.string().min(1, "When did it happen?"),
        location: z.string().trim().min(1, "Where did it happen?").max(200),
        description: z.string().trim().min(10, "Describe what happened (at least a sentence)").max(4000),
        injury: z.string().trim().max(1000).optional(),
        actionsTaken: z.string().trim().min(1, "What did staff do?").max(2000),
      })
      .parse(Object.fromEntries(form));
    const now = new Date();
    const inc = await db.incident.create({
      data: {
        ...d,
        injury: d.injury || "None observed",
        occurredAt: new Date(d.occurredAt),
        witnessed: form.get("witnessed") === "on",
        physicianNotified: form.get("physicianNotified") === "on" ? now : null,
        familyNotified: form.get("familyNotified") === "on" ? now : null,
        userId: user.id,
      },
    });
    id = inc.id;
    await audit(user.id, "INCIDENT_FILED", "Incident", inc.id, { type: d.type, residentId: d.residentId });
    await db.shiftNote.create({ data: { userId: user.id, residentId: d.residentId, priority: "HIGH", body: `Incident report filed: ${d.type.replace("_", " ").toLowerCase()}. ${d.description.slice(0, 200)}` } });
  } catch (e) {
    return { error: errMsg(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/incidents/${id}`);
}

export async function updateIncident(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("notes");
    const id = String(form.get("id"));
    const inc = await db.incident.findUniqueOrThrow({ where: { id } });
    if (inc.status === "CLOSED") return { error: "This report is closed" };
    const add = String(form.get("followUp") ?? "").trim();
    const close = form.get("close") === "on";
    const now = new Date();
    if (close && !["ADMIN", "NURSE"].includes(user.role)) return { error: "Only a nurse or administrator can close a report" };
    if (close && !(inc.physicianNotified || form.get("physicianNotified") === "on")) return { error: "Record that the physician was notified before closing" };
    const stamp = `${now.toLocaleString("en-US")} ${user.initials}: ${add}`;
    await db.incident.update({
      where: { id },
      data: {
        followUp: add ? (inc.followUp ? `${inc.followUp}\n${stamp}` : stamp) : inc.followUp,
        physicianNotified: inc.physicianNotified ?? (form.get("physicianNotified") === "on" ? now : null),
        familyNotified: inc.familyNotified ?? (form.get("familyNotified") === "on" ? now : null),
        ...(close ? { status: "CLOSED", closedAt: now, closedById: user.id } : {}),
      },
    });
    await audit(user.id, close ? "INCIDENT_CLOSED" : "INCIDENT_UPDATED", "Incident", id, { followUp: add });
    revalidatePath("/", "layout");
    return { message: close ? "Report closed" : "Saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
