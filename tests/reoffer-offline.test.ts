import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { session, resetDb, makeUser, makeResident, makeOrder, hhmm, slotAt } from "./helpers";
import { recordAdministration, dismissReoffer } from "@/app/(app)/pass/actions";

let tech: Awaited<ReturnType<typeof makeUser>>;
let resident: Awaited<ReturnType<typeof makeResident>>;

beforeEach(async () => {
  await resetDb();
  tech = await makeUser("tech", "MEDTECH");
  resident = await makeResident();
  session.user = tech;
});

async function due() {
  const slot = slotAt(0);
  const order = await makeOrder(resident.id, { times: hhmm(slot) });
  return { order, slot: slot.toISOString() };
}

describe("re-offers", () => {
  it("lets a refused dose be given on re-offer and closes the reminder", async () => {
    const { order, slot } = await due();
    const reofferAt = new Date(Date.now() + 15 * 60000).toISOString();
    const first = await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "REFUSED", reason: "Asleep, wouldn't wake", reofferAt });
    expect(first.ok).toBe(true);
    const refused = await db.administration.findFirstOrThrow();
    expect(refused.reofferAt).not.toBeNull();

    const again = await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "GIVEN", rightsChecked: true, reofferOf: refused.id });
    expect(again.ok).toBe(true);
    expect((await db.administration.findUniqueOrThrow({ where: { id: refused.id } })).reofferClosedAt).not.toBeNull();
    expect(await db.administration.count()).toBe(2);
  });

  it("still blocks a second entry for the same dose without a re-offer", async () => {
    const { order, slot } = await due();
    await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "REFUSED", reason: "Refused" });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "GIVEN", rightsChecked: true });
    expect(r.ok).toBe(false);
  });

  it("rejects a re-offer time more than 12 hours out", async () => {
    const { order, slot } = await due();
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "REFUSED", reason: "Refused", reofferAt: new Date(Date.now() + 13 * 3600000).toISOString() });
    expect(r.ok).toBe(false);
  });

  it("closing a re-offer needs a reason and is audited", async () => {
    const { order, slot } = await due();
    await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "REFUSED", reason: "Refused", reofferAt: new Date(Date.now() + 600000).toISOString() });
    const a = await db.administration.findFirstOrThrow();
    expect((await dismissReoffer({ adminId: a.id, reason: "" })).ok).toBe(false);
    expect((await dismissReoffer({ adminId: a.id, reason: "Still refusing" })).ok).toBe(true);
    expect(await db.auditLog.count({ where: { action: "REOFFER_CLOSED" } })).toBe(1);
  });
});

describe("offline entries", () => {
  it("keeps the time the dose actually happened and marks it as synced later", async () => {
    const { order, slot } = await due();
    const happened = new Date(Date.now() - 20 * 60000).toISOString();
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "GIVEN", rightsChecked: true, clientRecordedAt: happened });
    expect(r.ok).toBe(true);
    const a = await db.administration.findFirstOrThrow();
    expect(a.offline).toBe(true);
    expect(a.recordedAt.toISOString()).toBe(happened);
  });

  it("refuses offline entries older than 12 hours or in the future", async () => {
    const { order, slot } = await due();
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "GIVEN", rightsChecked: true, clientRecordedAt: new Date(Date.now() - 13 * 3600000).toISOString() })).ok).toBe(false);
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot, status: "GIVEN", rightsChecked: true, clientRecordedAt: new Date(Date.now() + 10 * 60000).toISOString() })).ok).toBe(false);
  });
});
