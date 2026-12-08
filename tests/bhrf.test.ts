import { describe, it, expect, beforeEach } from "vitest";
import { db } from "@/lib/db";
import { session, resetDb, makeUser, makeResident, makeOrder, hhmm, slotAt, testHome } from "./helpers";
import { recordAdministration, recordFollowUp, acknowledgeOrders, recordInjection } from "@/app/(app)/pass/actions";
import { startPass, returnFromPass } from "@/app/(app)/passes/actions";
import { fileIncident, updateIncident } from "@/app/(app)/incidents/actions";
import { injectionsDue, pendingAcks } from "@/lib/queries";

let bht: Awaited<ReturnType<typeof makeUser>>;
let resident: Awaited<ReturnType<typeof makeResident>>;

beforeEach(async () => {
  await resetDb();
  bht = await makeUser("tasha", "BHT");
  session.user = bht;
  resident = await makeResident();
});

async function dueNow(over: Record<string, unknown> = {}) {
  const slot = slotAt(-5);
  const order = await makeOrder(resident.id, { times: hhmm(slot), ...over });
  return { order, slot };
}

function fd(o: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
  return f;
}

async function expectRedirect(p: Promise<unknown>) {
  await expect(p).rejects.toMatchObject({ message: "NEXT_REDIRECT" });
}

describe("assisted self-administration", () => {
  it("won't sign a dose until the rights check is confirmed", async () => {
    const { order, slot } = await dueNow();
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN" });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("rights check") });
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true, observed: true })).ok).toBe(true);
    const a = await db.administration.findFirstOrThrow();
    expect(a).toMatchObject({ rightsChecked: true, observed: true });
  });

  it("blocks a BHT whose medication training has lapsed", async () => {
    session.user = await makeUser("kim", "BHT", { trained: false });
    await db.trainingRecord.create({ data: { userId: session.user.id, kind: "MED_ASSIST", completedAt: new Date(Date.now() - 400 * 86400000), expiresAt: new Date(Date.now() - 35 * 86400000), loggedById: bht.id } });
    const { order, slot } = await dueNow();
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("training") });
  });

  it("requires a before rating for PRNs and scores the follow-up from before/after", async () => {
    const order = await makeOrder(resident.id, { type: "PRN", times: "", psychotropic: true });
    expect((await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true, reason: "Anxious" })).ok).toBe(false);
    expect((await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true, reason: "Anxious", prnBefore: 7 })).ok).toBe(true);
    const a = await db.administration.findFirstOrThrow();
    expect(a.prnBefore).toBe(7);
    expect((await recordFollowUp({ adminId: a.id, after: 6 })).ok).toBe(true);
    expect((await db.administration.findUniqueOrThrow({ where: { id: a.id } })).followUpResult).toBe("PARTIAL");
  });
});

describe("medication change acknowledgement", () => {
  it("makes each staff member read a recent change before signing that med", async () => {
    const { order, slot } = await dueNow({ changedAt: new Date(), changeSummary: "Dose increased 100 mg → 200 mg" });
    expect((await pendingAcks(bht.id, await testHome())).map((o) => o.id)).toContain(order.id);
    const blocked = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(blocked).toMatchObject({ ok: false, error: expect.stringContaining("changed recently") });
    expect((await acknowledgeOrders([order.id])).ok).toBe(true);
    expect(await pendingAcks(bht.id, await testHome())).toHaveLength(0);
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true })).ok).toBe(true);
  });

  it("still lets staff record a refusal on a changed order", async () => {
    const { order, slot } = await dueNow({ changedAt: new Date() });
    expect((await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "REFUSED", reason: "Declined" })).ok).toBe(true);
  });
});

describe("homes", () => {
  it("keeps staff out of residents in homes they aren't assigned to", async () => {
    const other = await db.home.create({ data: { name: "Other House", type: "BHRF" } });
    const elsewhere = await makeResident({ homeId: other.id, firstName: "Else" });
    const slot = slotAt(-5);
    const order = await makeOrder(elsewhere.id, { times: hhmm(slot) });
    const r = await recordAdministration({ orderId: order.id, scheduledFor: slot.toISOString(), status: "GIVEN", rightsChecked: true });
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("home you aren't assigned to") });
    expect(await acknowledgeOrders([order.id])).toMatchObject({ ok: false });
  });
});

describe("home passes", () => {
  it("sends meds out, blocks signing while away, then counts back in and fills the MAR with Away", async () => {
    const order = await makeOrder(resident.id, { times: "08:00,20:00", quantityOnHand: 20 });
    const back = new Date(Date.now() + 26 * 3600000);
    const local = new Date(back.getTime() - back.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    await expectRedirect(startPass(undefined, fd({ residentId: resident.id, destination: "Mom's house", responsibleParty: "Mom 555-0100", expectedReturn: local, [`qty_${order.id}`]: "3" })));
    const pass = await db.leavePass.findFirstOrThrow({ include: { meds: true } });
    expect(pass.meds[0].qtySent).toBe(3);
    expect((await db.medOrder.findUniqueOrThrow({ where: { id: order.id } })).quantityOnHand).toBe(17);
    expect((await db.resident.findUniqueOrThrow({ where: { id: resident.id } })).status).toBe("AWAY");

    // Pretend they left 13 hours ago so a dose time fell during the pass.
    await db.leavePass.update({ where: { id: pass.id }, data: { departAt: new Date(Date.now() - 13 * 3600000) } });
    const missing = await returnFromPass(undefined, fd({ passId: pass.id, [`back_${pass.meds[0].id}`]: "3" }));
    expect(missing).toMatchObject({ error: expect.stringContaining("don't match") });
    const ok = await returnFromPass(undefined, fd({ passId: pass.id, [`back_${pass.meds[0].id}`]: "3", returnNote: "Mom says she forgot one dose" }));
    expect(ok?.message).toBeTruthy();
    expect((await db.medOrder.findUniqueOrThrow({ where: { id: order.id } })).quantityOnHand).toBe(20);
    expect((await db.resident.findUniqueOrThrow({ where: { id: resident.id } })).status).toBe("ACTIVE");
    const away = await db.administration.findMany({ where: { orderId: order.id, status: "AWAY" } });
    expect(away.length).toBeGreaterThanOrEqual(1);
  });

  it("requires a witness when controlled meds leave the building", async () => {
    const order = await makeOrder(resident.id, { controlled: true, schedule: "III", quantityOnHand: 10 });
    const back = new Date(Date.now() + 5 * 3600000);
    const local = new Date(back.getTime() - back.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const r = await startPass(undefined, fd({ residentId: resident.id, destination: "Court", responsibleParty: "Probation officer", expectedReturn: local, [`qty_${order.id}`]: "1" }));
    expect(r).toMatchObject({ error: expect.stringContaining("Witness") });
  });
});

describe("long-acting injections", () => {
  it("counts down from the last shot and needs a site", async () => {
    const order = await makeOrder(resident.id, { type: "INJECTION", times: "", injectionDays: 28, doseUnits: 0 });
    const day = new Date(Date.now() - 20 * 86400000).toLocaleDateString("en-CA");
    expect((await recordInjection({ orderId: order.id, status: "GIVEN", givenOn: day })).ok).toBe(false);
    expect((await recordInjection({ orderId: order.id, status: "GIVEN", givenOn: day, site: "Left deltoid", givenAt: "Clinic" })).ok).toBe(true);
    const [due] = await injectionsDue(await testHome());
    expect(due.daysLeft).toBe(8);
  });

  it("can't be signed from the regular med pass", async () => {
    const order = await makeOrder(resident.id, { type: "INJECTION", times: "", injectionDays: 28 });
    expect((await recordAdministration({ orderId: order.id, status: "GIVEN", rightsChecked: true })).ok).toBe(false);
  });
});

describe("medication errors", () => {
  it("can't be closed until the prescriber was told and their instructions recorded", async () => {
    const order = await makeOrder(resident.id);
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const noType = await fileIncident(undefined, fd({ residentId: resident.id, type: "MED_ERROR", occurredAt: local, location: "Med room", description: "Morning dose was not offered to the resident.", actionsTaken: "Called prescriber" }));
    expect(noType).toMatchObject({ error: expect.stringContaining("kind of medication error") });
    await expectRedirect(fileIncident(undefined, fd({ residentId: resident.id, type: "MED_ERROR", errorType: "OMISSION", orderId: order.id, occurredAt: local, location: "Med room", description: "Morning dose was not offered to the resident.", actionsTaken: "Called prescriber" })));
    const inc = await db.incident.findFirstOrThrow();
    expect(inc).toMatchObject({ errorType: "OMISSION", orderId: order.id });

    session.user = await makeUser("dana", "NURSE");
    expect(await updateIncident(undefined, fd({ id: inc.id, close: "on" }))).toMatchObject({ error: expect.stringContaining("notified") });
    expect(await updateIncident(undefined, fd({ id: inc.id, close: "on", physicianNotified: "on" }))).toMatchObject({ error: expect.stringContaining("prescriber said") });
    expect(await updateIncident(undefined, fd({ id: inc.id, close: "on", physicianNotified: "on", prescriberResponse: "Give now, resume tomorrow" }))).toMatchObject({ message: "Report closed" });
  });
});
