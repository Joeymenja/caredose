import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { session, resetDb, makeUser, makeResident, makeOrder } from "./helpers";
import { saveOrder, verifyOrder, discontinueOrder, recordMedReview, setResidentStatus } from "@/app/(app)/residents/actions";

const fd = (o: Record<string, string>) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.append(k, v)); return f; };
const redirected = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { return (e as { url?: string }).url ?? (e as Error).message; } };

let nurse: Awaited<ReturnType<typeof makeUser>>;
let bht: Awaited<ReturnType<typeof makeUser>>;
let resident: Awaited<ReturnType<typeof makeResident>>;

const newOrder = (over: Record<string, string> = {}) => fd({
  residentId: resident.id, drugName: "Sertraline", strength: "50 mg", form: "tablet", route: "PO", doseText: "1 tablet", doseUnits: "1",
  type: "SCHEDULED", times: "08:00", frequencyText: "Once daily", indication: "Depression", prescriber: "Dr. P", startDate: "2026-12-01",
  orderSource: "PRESCRIPTION", rxNumber: "RX1", quantityOnHand: "30", ...over,
});

beforeEach(async () => {
  await resetDb();
  nurse = await makeUser("nurse", "NURSE");
  bht = await makeUser("bht", "BHT");
  resident = await makeResident();
  session.user = nurse;
});

describe("entering orders", () => {
  it("saves a new order as needing a second check, then goes back to the med list", async () => {
    expect(await redirected(saveOrder(undefined, newOrder()))).toBe(`/residents/${resident.id}#meds`);
    const o = await db.medOrder.findFirstOrThrow();
    expect(o.verifiedAt).toBeNull();
    expect(o.orderSource).toBe("PRESCRIPTION");
    expect(o.rxNumber).toBe("RX1");
  });

  it("goes to the next blank order with Save and add another", async () => {
    expect(await redirected(saveOrder(undefined, newOrder({ another: "on", orderSource: "ADMISSION" })))).toBe(`/residents/${resident.id}/orders/new?added=1&admission=1`);
  });

  it("won't save a phone order unless it was read back", async () => {
    expect(await saveOrder(undefined, newOrder({ orderSource: "PHONE" }))).toMatchObject({ error: expect.stringMatching(/read the phone order back/i) });
    expect(await redirected(saveOrder(undefined, newOrder({ orderSource: "PHONE", readBack: "on" })))).toMatch(/#meds/);
  });

  it("lets a BHT enter orders only when made a med coordinator", async () => {
    session.user = bht;
    expect(await saveOrder(undefined, newOrder())).toMatchObject({ error: expect.stringMatching(/med coordinator/) });
    session.user = { ...bht, canEnterOrders: true } as typeof bht;
    expect(await redirected(saveOrder(undefined, newOrder()))).toMatch(/#meds/);
  });
});

describe("second check", () => {
  it("must be done by someone other than the person who entered it", async () => {
    const o = await makeOrder(resident.id, { createdById: nurse.id });
    expect(await verifyOrder(o.id)).toMatchObject({ ok: false });
    session.user = bht;
    expect(await verifyOrder(o.id)).toMatchObject({ ok: true });
    const after = await db.medOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(after.verifiedById).toBe(bht.id);
    expect(await db.auditLog.count({ where: { action: "ORDER_VERIFIED" } })).toBe(1);
  });
});

describe("stopping a med", () => {
  it("records leftovers returned to the pharmacy and takes them off the count", async () => {
    const o = await makeOrder(resident.id, { quantityOnHand: 12 });
    expect(await discontinueOrder(undefined, fd({ id: o.id, reason: "Stopped by Dr. P", leftover: "RETURNED" }))).toMatchObject({ message: "Stopped" });
    const after = await db.medOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(after.status).toBe("DISCONTINUED");
    expect(after.quantityOnHand).toBe(0);
    expect(await db.inventoryEvent.count({ where: { orderId: o.id, type: "RETURNED", quantity: -12 } })).toBe(1);
  });

  it("needs a witness to destroy a controlled med", async () => {
    const o = await makeOrder(resident.id, { controlled: true, schedule: "II", quantityOnHand: 5 });
    expect(await discontinueOrder(undefined, fd({ id: o.id, reason: "Stopped", leftover: "DESTROYED" }))).toHaveProperty("error");
    expect(await discontinueOrder(undefined, fd({ id: o.id, reason: "Stopped", leftover: "DESTROYED", witnessUser: "bht", witnessPass: "pw123456" }))).toMatchObject({ message: "Stopped" });
    const ev = await db.inventoryEvent.findFirstOrThrow({ where: { orderId: o.id } });
    expect(ev.type).toBe("WASTED");
    expect(ev.witnessId).toBe(bht.id);
  });

  it("needs to know who got meds sent with the resident", async () => {
    const o = await makeOrder(resident.id);
    expect(await discontinueOrder(undefined, fd({ id: o.id, reason: "Stopped", leftover: "SENT" }))).toMatchObject({ error: expect.stringMatching(/who/) });
  });
});

describe("med review", () => {
  it("applies keep / hold / stop for every med and leaves a note for the house", async () => {
    const a = await makeOrder(resident.id, { drugName: "Alpha" });
    const b = await makeOrder(resident.id, { drugName: "Beta" });
    const c = await makeOrder(resident.id, { drugName: "Gamma" });
    expect(await recordMedReview(undefined, fd({ residentId: resident.id, why: "Back from the hospital", [`d_${a.id}`]: "KEEP", [`d_${b.id}`]: "HOLD" }))).toMatchObject({ error: expect.stringMatching(/Gamma/) });
    expect(await redirected(recordMedReview(undefined, fd({ residentId: resident.id, why: "Back from the hospital", [`d_${a.id}`]: "KEEP", [`d_${b.id}`]: "HOLD", [`d_${c.id}`]: "STOP" })))).toMatch(/reviewed=1/);
    const st = Object.fromEntries((await db.medOrder.findMany()).map((o) => [o.drugName, o.status]));
    expect(st).toEqual({ Alpha: "ACTIVE", Beta: "ON_HOLD", Gamma: "DISCONTINUED" });
    const note = await db.shiftNote.findFirstOrThrow();
    expect(note.priority).toBe("HIGH");
    expect(note.body).toMatch(/Stopped: Gamma/);
  });
});

describe("discharge", () => {
  it("records meds sent home and stops every order", async () => {
    const o = await makeOrder(resident.id, { quantityOnHand: 10 });
    session.user = nurse;
    expect(await setResidentStatus(undefined, fd({ id: resident.id, status: "DISCHARGED", reason: "Home with family", [`sent_${o.id}`]: "7" }))).toMatchObject({ error: expect.stringMatching(/who/) });
    expect(await setResidentStatus(undefined, fd({ id: resident.id, status: "DISCHARGED", reason: "Home with family", [`sent_${o.id}`]: "7", givenTo: "Mother" }))).toMatchObject({ message: expect.any(String) });
    const after = await db.medOrder.findUniqueOrThrow({ where: { id: o.id } });
    expect(after.status).toBe("DISCONTINUED");
    expect(after.quantityOnHand).toBe(3);
  });
});
