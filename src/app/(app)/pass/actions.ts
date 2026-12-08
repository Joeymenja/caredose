"use server";

import { canManageOrders } from "@/lib/roles";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, assertCanAdminister } from "@/lib/auth";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { addDays, fmtTime, holdTriggers, isLate, PASS_WINDOW_MIN, prnEligibility, type Vitals } from "@/lib/schedule";

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const num = z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().finite().optional());

const RecordSchema = z.object({
  orderId: z.string().min(1),
  scheduledFor: z.string().optional().nullable(),
  status: z.enum(["GIVEN", "REFUSED", "HELD", "AWAY", "UNAVAILABLE"]),
  reason: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
  rightsChecked: z.boolean().optional(),
  observed: z.boolean().optional(),
  prnBefore: num,
  /** Not taken: when to offer it again (shows as a follow-up for whoever has the tablet then). */
  reofferAt: z.string().datetime().optional().nullable(),
  /** Recording the outcome of a re-offer: the earlier "not taken" entry for the same dose. */
  reofferOf: z.string().optional().nullable(),
  /** Documented on a tablet without internet: the time it actually happened (synced later). */
  clientRecordedAt: z.string().datetime().optional().nullable(),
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
    const user = await assertCanAdminister();
    const data = RecordSchema.parse(input);
    const order = await db.medOrder.findUnique({ where: { id: data.orderId }, include: { resident: true } });
    if (!order) return { ok: false, error: "Order not found" };
    await assertResidentAccess(user, order.residentId);
    if (order.type === "INJECTION") return { ok: false, error: "Record long-acting injections from the Injections page" };
    if (order.resident.status === "DISCHARGED") return { ok: false, error: "Resident is discharged" };
    if (order.status === "DISCONTINUED") return { ok: false, error: "This order is discontinued" };
    if (order.status === "ON_HOLD" && data.status === "GIVEN") return { ok: false, error: "This order is on hold and can't be given" };

    const vitals = Object.fromEntries(Object.entries(data.vitals ?? {}).filter(([, v]) => v !== undefined)) as Vitals;
    const isPrn = order.type === "PRN";
    const scheduledFor = !isPrn && data.scheduledFor ? new Date(data.scheduledFor) : null;
    if (!isPrn && !scheduledFor) return { ok: false, error: "Missing scheduled time" };
    const serverNow = new Date();
    // Offline entries keep the time they happened, if it's believable (not in the future, within 12 hours).
    let offline = false;
    let now = serverNow;
    if (data.clientRecordedAt) {
      const t = new Date(data.clientRecordedAt);
      if (t.getTime() > serverNow.getTime() + 2 * 60000 || serverNow.getTime() - t.getTime() > 12 * 3600000)
        return { ok: false, error: "This offline entry is too old to sync automatically. Enter it as a late entry with a note." };
      now = t;
      offline = true;
    }
    const late = scheduledFor ? isLate(scheduledFor, now) : false;
    const reofferAt = data.status !== "GIVEN" && data.reofferAt ? new Date(data.reofferAt) : null;
    if (reofferAt && (reofferAt < new Date(now.getTime() - 60000) || reofferAt.getTime() - now.getTime() > 12 * 3600000))
      return { ok: false, error: "Pick a re-offer time within the next 12 hours" };

    if (scheduledFor && scheduledFor.getTime() - now.getTime() > PASS_WINDOW_MIN * 60000)
      return { ok: false, error: `Too early: this dose can be documented from ${fmtTime(new Date(scheduledFor.getTime() - PASS_WINDOW_MIN * 60000))}` };
    if (data.status !== "GIVEN" && !data.reason) return { ok: false, error: "Please give a reason" };

    if (data.status === "GIVEN") {
      const ack = await db.orderAck.findFirst({ where: { orderId: order.id, userId: user.id, ackAt: { gte: order.changedAt } } });
      if (!ack && order.changedAt > addDays(now, -14)) return { ok: false, error: "This order changed recently. Read the change and tap “Got it” before signing." };
      const onPass = await db.leavePass.findFirst({ where: { residentId: order.residentId, returnedAt: null } });
      if (onPass) return { ok: false, error: "Resident is out on a home pass. Record this dose as Away, or check them back in first." };
      if (!data.rightsChecked) return { ok: false, error: "Confirm the rights check (right person, med, dose, route and time) before signing" };
      if (isPrn && data.prnBefore == null) return { ok: false, error: "Rate how the resident is feeling (0-10) before giving a PRN" };
      const missing = requiredVitalsMissing(order.requiredVitals, vitals);
      if (missing.length) return { ok: false, error: `Enter ${missing.join(", ")} before giving this med` };
      const hits = holdTriggers(order, vitals);
      if (hits.length) return { ok: false, error: `Hold parameter met: ${hits.join("; ")}. Record it as Held and notify the nurse.` };
      if (late && !data.note && !data.reofferOf) return { ok: false, error: "This dose is late. Add a note explaining why." };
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
        const dups = await tx.administration.findMany({ where: { orderId: order.id, scheduledFor, voidedAt: null }, orderBy: { recordedAt: "desc" } });
        const latest = dups[0];
        // A dose that wasn't taken can be offered again: the new entry records the outcome, the first one stays.
        const isReoffer = latest && latest.status !== "GIVEN" && latest.reofferAt && !latest.reofferClosedAt && (!data.reofferOf || data.reofferOf === latest.id);
        if (latest && !isReoffer) throw new Error("This dose was already documented. Refresh the page.");
        if (latest && isReoffer) await tx.administration.update({ where: { id: latest.id }, data: { reofferClosedAt: now } });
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
          rightsChecked: data.status === "GIVEN" && !!data.rightsChecked,
          observed: data.status === "GIVEN" && !!data.observed,
          prnBefore: isPrn && data.status === "GIVEN" ? data.prnBefore : null,
          vitals: Object.keys(vitals).length ? JSON.stringify(vitals) : null,
          followUpDueAt: isPrn && data.status === "GIVEN" ? new Date(now.getTime() + order.prnFollowUpMins * 60000) : null,
          reofferAt,
          offline,
          recordedAt: now,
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
      await audit(user.id, `ADMIN_${data.status}`, "Administration", admin.id, { order: `${order.drugName} ${order.strength}`, resident: order.residentId, scheduledFor, late, reason: data.reason, vitals, reofferAt, offline, syncedAt: offline ? serverNow : undefined }, tx);
      return admin;
    });

    revalidatePath("/", "layout");
    const label = { GIVEN: "Signed", REFUSED: "Refusal recorded", HELD: "Hold recorded", AWAY: "Away recorded", UNAVAILABLE: "Unavailable recorded" }[data.status];
    return { ok: true, message: `${label}: ${order.drugName.split(" (")[0]}${result.late ? " (late)" : ""}${reofferAt ? `. Re-offer at ${fmtTime(reofferAt)}` : ""}` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function recordFollowUp(input: { adminId: string; result?: string; after?: number | string | null; note?: string }): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const admin = await db.administration.findUnique({ where: { id: input.adminId } });
    if (!admin || admin.followUpAt || admin.voidedAt) return { ok: false, error: "Follow-up not needed" };
    await assertResidentAccess(user, admin.residentId);
    const after = input.after === "" || input.after == null ? null : Number(input.after);
    if (after != null && (!Number.isInteger(after) || after < 0 || after > 10)) return { ok: false, error: "Rating must be 0 to 10" };
    if (admin.prnBefore != null && after == null) return { ok: false, error: "Rate how the resident feels now (0-10)" };
    // With before/after ratings, the result follows from the numbers so it's consistent across staff.
    const result =
      after != null && admin.prnBefore != null
        ? after <= admin.prnBefore - 3 || after <= 2 ? "EFFECTIVE" : after < admin.prnBefore ? "PARTIAL" : "NOT_EFFECTIVE"
        : z.enum(["EFFECTIVE", "PARTIAL", "NOT_EFFECTIVE"]).parse(input.result);
    await db.administration.update({
      where: { id: admin.id },
      data: { followUpResult: result, prnAfter: after, followUpNote: input.note?.trim() || null, followUpAt: new Date(), followUpById: user.id },
    });
    await audit(user.id, "PRN_FOLLOWUP", "Administration", admin.id, { result, before: admin.prnBefore, after, note: input.note });
    revalidatePath("/", "layout");
    return { ok: true, message: result === "EFFECTIVE" ? "Recorded: it helped" : result === "PARTIAL" ? "Recorded: helped a little" : "Recorded: didn't help. Consider telling the BHP or nurse." };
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
    await assertResidentAccess(user, admin.residentId);
    const own = admin.userId === user.id && Date.now() - admin.recordedAt.getTime() < 12 * 3600000;
    if (!own && !canManageOrders(user)) return { ok: false, error: "Only the person who documented it (within 12 hours) or a nurse can correct it" };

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

/** Staff confirms they've read a new or changed order. */
export async function acknowledgeOrders(orderIds: string[]): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const ids = z.array(z.string().min(1)).max(200).parse(orderIds);
    for (const id of ids) {
      const o = await db.medOrder.findUnique({ where: { id }, select: { residentId: true } });
      if (!o) continue;
      await assertResidentAccess(user, o.residentId);
      await db.orderAck.create({ data: { orderId: id, userId: user.id } });
    }
    await audit(user.id, "ORDER_ACK", "MedOrder", null, { orderIds: ids });
    revalidatePath("/", "layout");
    return { ok: true, message: ids.length > 1 ? `${ids.length} changes acknowledged` : "Acknowledged" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

const InjectionSchema = z.object({
  orderId: z.string().min(1),
  status: z.enum(["GIVEN", "REFUSED", "UNAVAILABLE"]),
  givenOn: z.string().min(8),
  site: z.string().trim().max(100).optional(),
  givenAt: z.string().trim().max(200).optional(),
  note: z.string().trim().max(1000).optional(),
});

/** Long-acting injections are given by a nurse or at a clinic; staff records that it happened and where. */
export async function recordInjection(input: z.input<typeof InjectionSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const data = InjectionSchema.parse(input);
    const order = await db.medOrder.findUnique({ where: { id: data.orderId } });
    if (!order || order.type !== "INJECTION") return { ok: false, error: "Injection order not found" };
    await assertResidentAccess(user, order.residentId);
    const when = new Date(data.givenOn + "T12:00:00");
    if (isNaN(when.getTime()) || when > addDays(new Date(), 1)) return { ok: false, error: "Pick the date it was given (not in the future)" };
    if (data.status === "GIVEN" && !data.site) return { ok: false, error: "Enter the injection site" };
    if (data.status !== "GIVEN" && !data.note) return { ok: false, error: "Add a note explaining what happened" };
    const a = await db.administration.create({
      data: {
        orderId: order.id, residentId: order.residentId, recordedAt: when, status: data.status, userId: user.id, rightsChecked: data.status === "GIVEN",
        injectionSite: data.site || null, givenAt: data.givenAt || null, note: data.note || null, reason: data.status === "REFUSED" ? data.note : null,
      },
    });
    await audit(user.id, `INJECTION_${data.status}`, "Administration", a.id, { order: order.drugName, site: data.site, givenAt: data.givenAt, date: data.givenOn });
    revalidatePath("/", "layout");
    return { ok: true, message: data.status === "GIVEN" ? "Injection recorded. Next due date updated." : "Recorded" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

/** Close a re-offer reminder without a new entry (e.g. the nurse said not to re-offer). */
export async function dismissReoffer(input: { adminId: string; reason: string }): Promise<ActionResult> {
  try {
    const user = await assertUser("administer");
    const reason = input.reason?.trim();
    if (!reason) return { ok: false, error: "Say why it won't be offered again" };
    const a = await db.administration.findUnique({ where: { id: input.adminId } });
    if (!a || a.voidedAt || !a.reofferAt || a.reofferClosedAt) return { ok: false, error: "Nothing to close" };
    await assertResidentAccess(user, a.residentId);
    await db.administration.update({ where: { id: a.id }, data: { reofferClosedAt: new Date(), note: [a.note, `Not re-offered: ${reason}`].filter(Boolean).join(" · ") } });
    await audit(user.id, "REOFFER_CLOSED", "Administration", a.id, { reason });
    revalidatePath("/", "layout");
    return { ok: true, message: "Re-offer closed" };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}
