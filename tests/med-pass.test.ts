import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { session, resetDb, makeUser, makeResident, makeOrder, hhmm, slotAt } from "./helpers";
import { recordAdministration, recordFollowUp, voidAdministration } from "@/app/(app)/pass/actions";

let tech: Awaited<ReturnType<typeof makeUser>>;
let resident: Awaited<ReturnType<typeof makeResident>>;

beforeEach(async () => {
  await resetDb();
  tech = await makeUser("tech", "MEDTECH");
  resident = await makeResident();
  session.user = tech;
});

async function dueOrder(over: Record<string, unknown> = {}, minutesFromNow = 0) {
  const slot = slotAt(minutesFromNow);
  const order = await makeOrder(resident.id, { times: hhmm(slot), ...over });
  return { order, slot };
}

describe("recordAdministration: scheduled doses", () => {
  it("records a dose given on time and takes it from stock", async () => {
    const { order, slot } = await dueOrder();
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r.ok).toBe(true);
    expect((await db.medOrder.findUniqueOrThrow({ where: { id: order.id } })).quantityOnHand).toBe(9);
    expect(await db.inventoryEvent.count({ where: { orderId: order.id, type: "GIVEN" } })).toBe(1);
    expect(await db.auditLog.count({ where: { action: "ADMIN_GIVEN" } })).toBe(1);
  });

  it("refuses to document the same dose twice", async () => {
    const { order, slot } = await dueOrder();
    await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r).toMatchObject({ ok: false });
    expect(await db.administration.count()).toBe(1);
  });

  it("blocks documenting more than 60 minutes early", async () => {
    const { order, slot } = await dueOrder({}, 120);
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Too early") });
  });

  it("requires a note for a late dose and flags it late", async () => {
    const { order, slot } = await dueOrder({}, -120);
    const noNote = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(noNote).toMatchObject({ ok: false, error: expect.stringContaining("late") });
    const ok = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true, note: "Resident asleep" });
    expect(ok.ok).toBe(true);
    expect((await db.administration.findFirstOrThrow()).late).toBe(true);
  });

  it("requires the order's vitals before giving", async () => {
    const { order, slot } = await dueOrder({ requiredVitals: "BP,PULSE" });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true, vitals: { pulse: 70 } });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("blood pressure") });
  });

  it("blocks the dose when a hold parameter is met", async () => {
    const { order, slot } = await dueOrder({ requiredVitals: "PULSE", holdPulseBelow: 60 });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true, vitals: { pulse: 52 } });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Hold parameter") });
    expect(await db.administration.count()).toBe(0);
  });

  it("saves vitals from the pass into the vitals log", async () => {
    const { order, slot } = await dueOrder({ requiredVitals: "PULSE", holdPulseBelow: 60 });
    await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true, vitals: { pulse: 72 } });
    expect((await db.vitalSign.findFirstOrThrow()).pulse).toBe(72);
  });

  it("requires a reason for refusals and does not touch stock", async () => {
    const { order, slot } = await dueOrder();
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "REFUSED" })).ok).toBe(false);
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "REFUSED", reason: "Declined" })).ok).toBe(true);
    expect((await db.medOrder.findUniqueOrThrow({ where: { id: order.id } })).quantityOnHand).toBe(10);
  });

  it("won't give a med that's on hold or discontinued", async () => {
    const { order, slot } = await dueOrder({ status: "ON_HOLD" });
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true })).ok).toBe(false);
    await db.medOrder.update({ where: { id: order.id }, data: { status: "DISCONTINUED" } });
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "HELD", reason: "x" })).ok).toBe(false);
  });

  it("won't give more than is in stock", async () => {
    const { order, slot } = await dueOrder({ quantityOnHand: 0.5 });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("Stock") });
  });

  it("blocks read-only users", async () => {
    session.user = await makeUser("viewer", "VIEWER");
    const { order, slot } = await dueOrder();
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true })).ok).toBe(false);
  });

  it("won't document for a discharged resident", async () => {
    const { order, slot } = await dueOrder();
    await db.resident.update({ where: { id: resident.id }, data: { status: "DISCHARGED" } });
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true })).ok).toBe(false);
  });
});

describe("PRN", () => {
  it("needs a reason, sets a follow-up, and enforces the interval", async () => {
    const order = await makeOrder(resident.id, { type: "PRN", times: "", prnMinHours: 4, prnMaxPerDay: 3, prnFollowUpMins: 30 });
    expect((await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true })).ok).toBe(false);
    const r = await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true, prnBefore: 6, reason: "Headache" });
    expect(r.ok).toBe(true);
    const a = await db.administration.findFirstOrThrow();
    expect(a.followUpDueAt!.getTime() - a.recordedAt.getTime()).toBeCloseTo(30 * 60000, -4);
    const again = await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true, prnBefore: 6, reason: "Still hurts" });
    expect(again).toMatchObject({ ok: false, error: expect.stringContaining("Not yet") });
  });

  it("records a follow-up once", async () => {
    const order = await makeOrder(resident.id, { type: "PRN", times: "" });
    await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true, prnBefore: 6, reason: "Pain" });
    const a = await db.administration.findFirstOrThrow();
    expect((await recordFollowUp({ adminId: a.id })).ok).toBe(false); // needs an "after" rating
    expect((await recordFollowUp({ adminId: a.id, after: 2 })).ok).toBe(true);
    expect((await db.administration.findUniqueOrThrow({ where: { id: a.id } })).followUpResult).toBe("EFFECTIVE");
    expect((await recordFollowUp({ adminId: a.id, after: 2 })).ok).toBe(false);
  });
});

describe("voidAdministration (entered in error)", () => {
  it("strikes out the entry, returns stock, and frees the slot", async () => {
    const { order, slot } = await dueOrder();
    await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    const a = await db.administration.findFirstOrThrow();
    expect((await voidAdministration({ adminId: a.id, reason: "" })).ok).toBe(false);
    expect((await voidAdministration({ adminId: a.id, reason: "Wrong resident" })).ok).toBe(true);
    expect((await db.medOrder.findUniqueOrThrow({ where: { id: order.id } })).quantityOnHand).toBe(10);
    expect((await db.administration.findFirstOrThrow()).voidedAt).not.toBeNull();
    // the dose can now be documented correctly
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true })).ok).toBe(true);
  });

  it("only the person who documented it, or a nurse, can strike it out", async () => {
    const { order, slot } = await dueOrder();
    await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    const a = await db.administration.findFirstOrThrow();
    session.user = await makeUser("tech2", "MEDTECH");
    expect((await voidAdministration({ adminId: a.id, reason: "x" })).ok).toBe(false);
    session.user = await makeUser("nurse", "NURSE");
    expect((await voidAdministration({ adminId: a.id, reason: "x" })).ok).toBe(true);
  });
});
