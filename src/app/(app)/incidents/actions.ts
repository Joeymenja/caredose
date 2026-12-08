"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess } from "@/lib/homes";
import { INCIDENT_TYPES, MED_ERROR_TYPES } from "@/lib/incidents";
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
        type: z.enum(Object.keys(INCIDENT_TYPES) as [string, ...string[]]),
        occurredAt: z.string().min(1, "When did it happen?"),
        location: z.string().trim().min(1, "Where did it happen?").max(200),
        description: z.string().trim().min(10, "Describe what happened (at least a sentence)").max(4000),
        injury: z.string().trim().max(1000).optional(),
        actionsTaken: z.string().trim().min(1, "What did staff do?").max(2000),
      })
      .parse(Object.fromEntries(form));
    await assertResidentAccess(user, d.residentId);
    const now = new Date();
    let med: { errorType: string | null; orderId: string | null; prescriberNotified: Date | null; prescriberResponse: string } = { errorType: null, orderId: null, prescriberNotified: null, prescriberResponse: "" };
    if (d.type === "MED_ERROR") {
      const errorType = String(form.get("errorType") ?? "");
      if (!(errorType in MED_ERROR_TYPES)) return { error: "Choose what kind of medication error it was" };
      const orderId = String(form.get("orderId") ?? "") || null;
      if (orderId) {
        const o = await db.medOrder.findUnique({ where: { id: orderId } });
        if (!o || o.residentId !== d.residentId) return { error: "That medication isn't on this resident's list" };
      }
      med = { errorType, orderId, prescriberNotified: form.get("physicianNotified") === "on" ? now : null, prescriberResponse: String(form.get("prescriberResponse") ?? "").trim() };
    }
    const inc = await db.incident.create({
      data: {
        ...d,
        ...med,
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
    await db.shiftNote.create({ data: { userId: user.id, residentId: d.residentId, priority: "HIGH", body: `Incident report filed: ${INCIDENT_TYPES[d.type].toLowerCase()}. ${d.description.slice(0, 200)}` } });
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
    await assertResidentAccess(user, inc.residentId);
    if (inc.status === "CLOSED") return { error: "This report is closed" };
    const response = String(form.get("prescriberResponse") ?? "").trim();
    const add = String(form.get("followUp") ?? "").trim();
    const close = form.get("close") === "on";
    const now = new Date();
    if (close && !["ADMIN", "NURSE", "BHP"].includes(user.role)) return { error: "Only a nurse, BHP or administrator can close a report" };
    const prescriberTold = inc.physicianNotified || inc.prescriberNotified || form.get("physicianNotified") === "on";
    if (close && !prescriberTold && ["MED_ERROR", "FALL", "SELF_HARM", "EMERGENCY", "INJURY"].includes(inc.type)) return { error: "Record that the prescriber/physician was notified before closing" };
    if (close && inc.type === "MED_ERROR" && !(inc.prescriberResponse || response)) return { error: "Record what the prescriber said to do before closing a medication error (R9-10-718)" };
    const stamp = `${now.toLocaleString("en-US")} ${user.initials}: ${add}`;
    await db.incident.update({
      where: { id },
      data: {
        followUp: add ? (inc.followUp ? `${inc.followUp}\n${stamp}` : stamp) : inc.followUp,
        physicianNotified: inc.physicianNotified ?? (form.get("physicianNotified") === "on" ? now : null),
        ...(inc.type === "MED_ERROR" ? { prescriberNotified: inc.prescriberNotified ?? (form.get("physicianNotified") === "on" ? now : null), prescriberResponse: response || inc.prescriberResponse } : {}),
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
