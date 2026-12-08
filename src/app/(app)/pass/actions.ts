"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { can } from "@/lib/roles";
import { addDays, fmtTime, holdTriggers, isLate, PASS_WINDOW_MIN, prnEligibility, type Vitals } from "@/lib/schedule";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const num = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().finite().optional());

const RecordSchema = z.object({
  orderId: z.string().min(1),
  scheduledFor: z.string().optional().nullable(),
  status: z.enum(["GIVEN", "REFUSED", "HELD", "AWAY", "UNAVAILABLE"]),
  reason: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
  vitals: z
    .object({ bpSys: num, bpDia: num, pulse: num, bg: num, pain: num, temp: num, spo2: num })
    .partial()
    .optional(),
});

function requiredVitalsMissing(required: string, v: Vitals) {
  const need = required.split(",").filter(Boolean);
  const missing: string[] = [];
  for (const k of need) {
    if (k === "BP" && (v.bpSys == null || v.bpDia == null)) missing.push("blood pressure");
    if (k === "PULSE" && v.pulse == null) missing.push("pulse");
    if (k === "BG" && v.bg == null) missing.push("blood sugar");
    if (k === "PAIN" && v.pain == null) missing.push("pain score");
    if (k === "TEMP" && v.temp == null) missing.push("temperature");
    if (k === "SPO2" && v.spo2 == null) missing.push("oxygen saturation");
  }
  return missing;
}

export async function recordAdministration(input: z.input<typeof RecordSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const data = RecordSchema.parse(input);
    const order = await db.medOrder.findUnique({ where: { id: data.orderId }, include: { resident: true } });
    if (!order) return { ok: false, error: "Order not found" };
    if (order.resident.status === "DISCHARGED") return { ok: false, error: "Resident is discharged" };
    if (order.status === "DISCONTINUED") return { ok: false, error: "This order is discontinued" };
    if (order.status === "ON_HOLD" && data.status === "GIVEN") return { ok: false, error: "This order is on hold and can't be given" };

    const vitals = Object.fromEntries(Object.entries(data.vitals ?? {}).filter(([, v]) => v !== undefined)) as Vitals;
    const isPrn = order.type === "PRN";
    const scheduledFor = !isPrn && data.scheduledFor ? new Date(data.scheduledFor) : null;
    if (!isPrn && !scheduledFor) return { ok: false, error: "Missing scheduled time" };
    const now = new Date();
    const late = scheduledFor ? isLate(scheduledFor, now) : false;

    if (scheduledFor && scheduledFor.getTime() - now.getTime() > PASS_WINDOW_MIN * 60000)
      return { ok: false, error: `Too early: this dose can be documented from ${fmtTime(new Date(scheduledFor.getTime() - PASS_WINDOW_MIN * 60000))}` };
    if (data.status !== "GIVEN" && !data.reason) return { ok: false, error: "Please give a reason" };

    if (data.status === "GIVEN") {
      const missing = requiredVitalsMissing(order.requiredVitals, vitals);
      if (missing.length) return { ok: false, error: `Enter ${missing.join(", ")} before giving this med` };
      const hits = holdTriggers(order, vitals);
      if (hits.length) return { ok: false, error: `Hold parameter met: ${hits.join("; ")}. Record it as Held and notify the nurse.` };
      if (late && !data.note) return { ok: false, error: "This dose is late. Add a note explaining why." };
      if (isPrn) {
        if (!data.reason) return { ok: false, error: "Enter the reason for this PRN dose" };
        const prior = await db.administration.findMany({
          where: { orderId: order.id, status: "GIVEN", voidedAt: null, recordedAt: { gte: addDays(now, -1) } },
          select: { recordedAt: true },
        });
        const elig = prnEligibility(order, prior.map((p) => p.recordedAt), now);
        if (!elig.ok) return { ok: false, error: `Not yet: ${elig.reason}` };
      }
      if (order.doseUnits > 0 && order.quantityOnHand < order.doseUnits)
        return { ok: false, error: "Stock on hand is too low for this dose. Record as Med unavailable, or receive a delivery first." };
    }

    const result = await db.$transaction(async (tx) => {
      if (scheduledFor) {
        const dup = await tx.administration.findFirst({ where: { orderId: order.id, scheduledFor, voidedAt: null } });
        if (dup) throw new Error("This dose was already documented. Refresh the page.");
      }
      const admin = await tx.administration.create({
        data: {
          orderId: order.id,
          residentId: order.residentId,
          scheduledFor,
          status: data.status,
          late,
          reason: data.reason || null,
          note: data.note || null,
          vitals: Object.keys(vitals).length ? JSON.stringify(vitals) : null,
          followUpDueAt: isPrn && data.status === "GIVEN" ? new Date(now.getTime() + order.prnFollowUpMins * 60000) : null,
          userId: user.id,
        },
      });
      if (Object.keys(vitals).length) {
        // Vitals taken at med pass also go into the resident's vitals log for trends.
        await tx.vitalSign.create({
          data: {
            residentId: order.residentId, userId: user.id, note: `At med pass (${order.drugName})`,
            bpSys: vitals.bpSys, bpDia: vitals.bpDia, pulse: vitals.pulse, bg: vitals.bg, pain: vitals.pain, temp: vitals.temp, spo2: vitals.spo2,
          },
        });
      }
      if (data.status === "GIVEN" && order.doseUnits > 0) {
        const balance = order.quantityOnHand - order.doseUnits;
        await tx.medOrder.update({ where: { id: order.id }, data: { quantityOnHand: balance } });
        await tx.inventoryEvent.create({
          data: { orderId: order.id, type: "GIVEN", quantity: -order.doseUnits, balanceAfter: balance, userId: user.id, note: `Administration ${admin.id}` },
        });
      }
      await audit(user.id, `ADMIN_${data.status}`, "Administration", admin.id, { order: `${order.drugName} ${order.strength}`, resident: order.residentId, scheduledFor, late, reason: data.reason, vitals }, tx);
      return admin;
    });

    revalidatePath("/", "layout");
    const label = { GIVEN: "Given", REFUSED: "Refusal", HELD: "Hold", AWAY: "Away", UNAVAILABLE: "Unavailable" }[data.status];
    return { ok: true, message: `${label} recorded for ${order.drugName}${result.late ? " (late)" : ""}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function recordFollowUp(input: { adminId: string; result: string; note?: string }): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const result = z.enum(["EFFECTIVE", "PARTIAL", "NOT_EFFECTIVE"]).parse(input.result);
    const admin = await db.administration.findUnique({ where: { id: input.adminId } });
    if (!admin || admin.followUpAt || admin.voidedAt) return { ok: false, error: "Follow-up not needed" };
    await db.administration.update({
      where: { id: admin.id },
      data: { followUpResult: result, followUpNote: input.note?.trim() || null, followUpAt: new Date(), followUpById: user.id },
    });
    await audit(user.id, "PRN_FOLLOWUP", "Administration", admin.id, { result, note: input.note });
    revalidatePath("/", "layout");
    return { ok: true, message: "Follow-up recorded" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

/** Strike out an entry made in error. The original stays in the record and audit trail. */
export async function voidAdministration(input: { adminId: string; reason: string }): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const reason = input.reason?.trim();
    if (!reason) return { ok: false, error: "A reason is required" };
    const admin = await db.administration.findUnique({ where: { id: input.adminId }, include: { order: true } });
    if (!admin || admin.voidedAt) return { ok: false, error: "Entry not found" };
    const own = admin.userId === user.id && Date.now() - admin.recordedAt.getTime() < 12 * 3600000;
    if (!own && !can(user.role, "manageOrders")) return { ok: false, error: "Only the person who documented it (this shift) or a nurse can correct it" };

    await db.$transaction(async (tx) => {
      await tx.administration.update({ where: { id: admin.id }, data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason } });
      if (admin.status === "GIVEN" && admin.order.doseUnits > 0) {
        const fresh = await tx.medOrder.findUniqueOrThrow({ where: { id: admin.orderId } });
        const balance = fresh.quantityOnHand + admin.order.doseUnits;
        await tx.medOrder.update({ where: { id: admin.orderId }, data: { quantityOnHand: balance } });
        await tx.inventoryEvent.create({
          data: { orderId: admin.orderId, type: "ADJUSTED", quantity: admin.order.doseUnits, balanceAfter: balance, userId: user.id, note: `Entry in error, returned to stock: ${reason}` },
        });
      }
      await audit(user.id, "ADMIN_VOIDED", "Administration", admin.id, { reason, original: admin.status }, tx);
    });
    revalidatePath("/", "layout");
    return { ok: true, message: "Entry struck out" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}
