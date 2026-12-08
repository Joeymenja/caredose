"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, verifyWitness } from "@/lib/auth";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { dosesBetween } from "@/lib/schedule";
import type { FormState } from "@/components/action-form";

function err(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid input";
  return e instanceof Error ? e.message : "Something went wrong";
}

export async function startPass(_: FormState, form: FormData): Promise<FormState> {
  let passId = "";
  try {
    const user = await assertUser("administer");
    const residentId = String(form.get("residentId") ?? "");
    await assertResidentAccess(user, residentId);
    const d = z
      .object({
        destination: z.string().trim().min(2, "Where are they going?").max(200),
        responsibleParty: z.string().trim().min(2, "Who is responsible for them and their meds?").max(200),
        expectedReturn: z.string().min(10, "When are they coming back?"),
        note: z.string().trim().max(1000).optional(),
      })
      .parse(Object.fromEntries(form));
    const back = new Date(d.expectedReturn);
    if (isNaN(back.getTime()) || back <= new Date()) return { error: "Return time must be in the future" };
    const resident = await db.resident.findUniqueOrThrow({ where: { id: residentId }, include: { orders: { where: { status: "ACTIVE", type: { in: ["SCHEDULED", "PRN"] } } } } });
    if (resident.status !== "ACTIVE") return { error: "Resident is already away or discharged" };
    const open = await db.leavePass.findFirst({ where: { residentId, returnedAt: null } });
    if (open) return { error: "This resident already has an open pass" };

    const meds = resident.orders
      .map((o) => ({ o, qty: Number(form.get(`qty_${o.id}`) ?? 0) }))
      .filter((m) => Number.isFinite(m.qty) && m.qty > 0);
    for (const m of meds) if (m.qty > m.o.quantityOnHand) return { error: `Only ${m.o.quantityOnHand} ${m.o.drugName} on hand` };
    const controlled = meds.some((m) => m.o.controlled);
    const witness = controlled ? await verifyWitness(String(form.get("witnessUser") ?? ""), String(form.get("witnessPass") ?? ""), user.id) : null;

    await db.$transaction(async (tx) => {
      const pass = await tx.leavePass.create({ data: { residentId, destination: d.destination, responsibleParty: d.responsibleParty, expectedReturn: back, note: d.note ?? "", outById: user.id } });
      passId = pass.id;
      for (const m of meds) {
        await tx.leavePassMed.create({ data: { passId: pass.id, orderId: m.o.id, qtySent: m.qty } });
        const bal = m.o.quantityOnHand - m.qty;
        await tx.medOrder.update({ where: { id: m.o.id }, data: { quantityOnHand: bal } });
        await tx.inventoryEvent.create({ data: { orderId: m.o.id, type: "ADJUSTED", quantity: -m.qty, balanceAfter: bal, userId: user.id, witnessId: witness?.id, note: `Sent on home pass with ${d.responsibleParty}` } });
      }
      await tx.resident.update({ where: { id: residentId }, data: { status: "AWAY", awayReason: `Home pass: ${d.destination}` } });
      await audit(user.id, "PASS_OUT", "LeavePass", pass.id, { residentId, destination: d.destination, meds: meds.map((m) => [m.o.drugName, m.qty]), witness: witness?.id }, tx);
    });
  } catch (e) {
    return { error: err(e) };
  }
  revalidatePath("/", "layout");
  redirect(`/passes/${passId}`);
}

export async function returnFromPass(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("administer");
    const id = String(form.get("passId") ?? "");
    const pass = await db.leavePass.findUniqueOrThrow({ where: { id }, include: { meds: { include: { order: true } }, resident: true } });
    await assertResidentAccess(user, pass.residentId);
    if (pass.returnedAt) return { error: "Already checked back in" };
    const now = new Date();
    const returnNote = String(form.get("returnNote") ?? "").trim();
    const lines = pass.meds.map((m) => ({ m, back: Number(form.get(`back_${m.id}`)) }));
    for (const l of lines) if (!Number.isFinite(l.back) || l.back < 0 || l.back > l.m.qtySent) return { error: `Enter how many ${l.m.order.drugName} came back (0 to ${l.m.qtySent})` };

    // Expected use = scheduled doses while away. A mismatch is flagged for the nurse.
    const mismatches: string[] = [];
    for (const l of lines) {
      const expected = (dosesBetween(l.m.order, pass.departAt, now)).length * (l.m.order.doseUnits || 1);
      const used = l.m.qtySent - l.back;
      if (l.m.order.type === "SCHEDULED" && Math.abs(used - expected) > 0.01) mismatches.push(`${l.m.order.drugName}: ${used} used, ${expected} expected`);
    }
    if (mismatches.length && !returnNote) return { error: `Counts don't match what was scheduled (${mismatches.join("; ")}). Add a note on what the family reported.` };
    const controlled = lines.some((l) => l.m.order.controlled && l.back > 0);
    const witness = controlled ? await verifyWitness(String(form.get("witnessUser") ?? ""), String(form.get("witnessPass") ?? ""), user.id) : null;

    await db.$transaction(async (tx) => {
      for (const l of lines) {
        await tx.leavePassMed.update({ where: { id: l.m.id }, data: { qtyReturned: l.back } });
        if (l.back > 0) {
          const fresh = await tx.medOrder.findUniqueOrThrow({ where: { id: l.m.orderId } });
          const bal = fresh.quantityOnHand + l.back;
          await tx.medOrder.update({ where: { id: l.m.orderId }, data: { quantityOnHand: bal } });
          await tx.inventoryEvent.create({ data: { orderId: l.m.orderId, type: "ADJUSTED", quantity: l.back, balanceAfter: bal, userId: user.id, witnessId: witness?.id, note: "Returned from home pass" } });
        }
      }
      // Document every undocumented scheduled dose during the pass as Away, so the MAR has no blanks.
      const orders = await tx.medOrder.findMany({ where: { residentId: pass.residentId, type: "SCHEDULED", status: { in: ["ACTIVE", "ON_HOLD"] } } });
      for (const o of orders) {
        const sent = pass.meds.find((m) => m.orderId === o.id);
        for (const slot of dosesBetween(o, pass.departAt, now)) {
          const exists = await tx.administration.findFirst({ where: { orderId: o.id, scheduledFor: slot, voidedAt: null } });
          if (exists) continue;
          await tx.administration.create({
            data: { orderId: o.id, residentId: o.residentId, scheduledFor: slot, recordedAt: now, status: "AWAY", userId: user.id, reason: sent ? `On home pass. Dose sent with ${pass.responsibleParty}.` : "On home pass. No supply sent." },
          });
        }
      }
      await tx.leavePass.update({ where: { id }, data: { returnedAt: now, inById: user.id, returnNote: [returnNote, mismatches.length ? `Count check: ${mismatches.join("; ")}` : "Counts matched the schedule."].filter(Boolean).join(" ") } });
      await tx.resident.update({ where: { id: pass.residentId }, data: { status: "ACTIVE", awayReason: null } });
      await audit(user.id, "PASS_IN", "LeavePass", id, { returned: lines.map((l) => [l.m.order.drugName, l.back]), mismatches, witness: witness?.id }, tx);
    });
    revalidatePath("/", "layout");
    return { message: mismatches.length ? "Checked in. Count differences were noted for the nurse." : "Welcome back! Checked in and counts matched." };
  } catch (e) {
    return { error: err(e) };
  }
}
