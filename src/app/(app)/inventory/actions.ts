"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, verifyWitness } from "@/lib/auth";
import { assertResidentAccess, getActiveHome } from "@/lib/homes";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

function errMsg(e: unknown) {
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? "Invalid input";
  return e instanceof Error ? e.message : "Something went wrong";
}

async function witnessFrom(form: FormData, userId: string) {
  return verifyWitness(String(form.get("witnessUser") ?? ""), String(form.get("witnessPass") ?? ""), userId);
}

/** RECEIVED (delivery), WASTED (dropped/refused dose destroyed), RETURNED (to pharmacy), ADJUSTED (correction). */
export async function stockEvent(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("inventory");
    const orderId = String(form.get("orderId"));
    const type = z.enum(["RECEIVED", "WASTED", "RETURNED", "ADJUSTED"]).parse(form.get("type"));
    const qty = z.coerce.number().positive("Enter a quantity above zero").parse(form.get("quantity"));
    const direction = type === "RECEIVED" ? 1 : type === "ADJUSTED" ? (form.get("direction") === "down" ? -1 : 1) : -1;
    const note = String(form.get("note") ?? "").trim();
    if (type !== "RECEIVED" && !note) return { error: "A reason is required" };

    const order = await db.medOrder.findUniqueOrThrow({ where: { id: orderId } });
    await assertResidentAccess(user, order.residentId);
    // Controlled meds: every movement other than a delivery needs a second staff member.
    const needsWitness = order.controlled && type !== "RECEIVED";
    const witness = needsWitness || (order.controlled && form.get("witnessUser")) ? await witnessFrom(form, user.id) : null;
    const change = qty * direction;
    const balance = order.quantityOnHand + change;
    if (balance < 0) return { error: `That would leave a negative balance (on hand: ${order.quantityOnHand})` };

    await db.$transaction(async (tx) => {
      await tx.medOrder.update({
        where: { id: orderId },
        data: { quantityOnHand: balance, ...(type === "RECEIVED" ? { refillRequested: null } : {}) },
      });
      const ev = await tx.inventoryEvent.create({
        data: { orderId, type, quantity: change, balanceAfter: balance, note: note || null, userId: user.id, witnessId: witness?.id ?? null },
      });
      await audit(user.id, `STOCK_${type}`, "InventoryEvent", ev.id, { orderId, drug: order.drugName, change, balance, witness: witness?.username, note }, tx);
    });
    revalidatePath("/", "layout");
    return { message: `Recorded. New balance: ${balance}` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function requestRefill(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("inventory");
    const orderId = String(form.get("orderId"));
    const existing = await db.medOrder.findUniqueOrThrow({ where: { id: orderId } });
    await assertResidentAccess(user, existing.residentId);
    const order = await db.medOrder.update({ where: { id: orderId }, data: { refillRequested: new Date() } });
    await audit(user.id, "REFILL_REQUESTED", "MedOrder", orderId, { drug: order.drugName, onHand: order.quantityOnHand });
    revalidatePath("/", "layout");
    return { message: "Refill marked as requested" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

/** Controlled count at handoff (whenever the med keys change hands), signed by the counter and the person taking over. */
export async function submitShiftCount(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("inventory");
    const witness = await witnessFrom(form, user.id);
    const home = await getActiveHome(user);
    const orders = await db.medOrder.findMany({ where: { controlled: true, status: { not: "DISCONTINUED" }, resident: { homeId: home?.id ?? "__none__", status: { not: "DISCHARGED" } } } });
    const lines = orders.map((o) => {
      const raw = form.get(`count_${o.id}`);
      if (raw === null || raw === "") throw new Error(`Enter a count for ${o.drugName} ${o.strength}`);
      return { orderId: o.id, expected: o.quantityOnHand, counted: Number(raw) };
    });
    const discrepancies = lines.filter((l) => l.counted !== l.expected).length;
    const note = String(form.get("note") ?? "").trim();
    if (discrepancies && !note) return { error: `${discrepancies} count(s) don't match. Explain in the note; the nurse/administrator will be alerted.` };

    // Either person can hold the tablet: the signed-in user is taking the keys or handing them over.
    const taking = String(form.get("direction") ?? "handing") === "taking";
    const count = await db.shiftCount.create({
      data: {
        homeId: home?.id ?? null,
        outgoingId: taking ? witness.id : user.id,
        incomingId: taking ? user.id : witness.id,
        discrepancies, note: note || null, lines: { create: lines },
      },
    });
    await audit(user.id, "SHIFT_COUNT", "ShiftCount", count.id, { witness: witness.username, keysTo: taking ? user.username : witness.username, discrepancies, lines });
    if (discrepancies) {
      await db.shiftNote.create({
        data: { userId: user.id, priority: "HIGH", body: `Narcotic count discrepancy (${discrepancies} item${discrepancies > 1 ? "s" : ""}). Counted with ${witness.name}. ${note}` },
      });
    }
    revalidatePath("/", "layout");
    return { message: discrepancies ? `Count saved with ${discrepancies} discrepancies. A high-priority note was posted and the nurse will see it.` : `Count saved. Everything matched. The keys are with ${taking ? user.name : witness.name}.` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}
