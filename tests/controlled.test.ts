import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { session, resetDb, makeUser, makeResident, makeOrder } from "./helpers";
import { stockEvent, submitShiftCount } from "@/app/(app)/inventory/actions";

const fd = (o: Record<string, string>) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.append(k, v)); return f; };

let tech: Awaited<ReturnType<typeof makeUser>>;
let order: Awaited<ReturnType<typeof makeOrder>>;

beforeEach(async () => {
  await resetDb();
  tech = await makeUser("tech", "MEDTECH");
  await makeUser("witness", "MEDTECH");
  const r = await makeResident();
  order = await makeOrder(r.id, { controlled: true, schedule: "II", quantityOnHand: 20 });
  session.user = tech;
});

describe("controlled substance stock", () => {
  it("needs a witness to waste, and the witness can't be yourself", async () => {
    const base = { orderId: order.id, type: "WASTED", quantity: "1", note: "Dropped" };
    expect((await stockEvent(undefined, fd(base)))?.error).toBeTruthy();
    expect((await stockEvent(undefined, fd({ ...base, witnessUser: "tech", witnessPass: "pw123456" })))?.error).toMatch(/different/);
    expect((await stockEvent(undefined, fd({ ...base, witnessUser: "witness", witnessPass: "wrong" })))?.error).toMatch(/wrong/);
    const ok = await stockEvent(undefined, fd({ ...base, witnessUser: "witness", witnessPass: "pw123456" }));
    expect(ok?.message).toMatch(/19/);
    const ev = await db.inventoryEvent.findFirstOrThrow({ where: { type: "WASTED" } });
    expect(ev.witnessId).not.toBeNull();
  });

  it("never lets the balance go negative", async () => {
    const r = await stockEvent(undefined, fd({ orderId: order.id, type: "WASTED", quantity: "25", note: "x", witnessUser: "witness", witnessPass: "pw123456" }));
    expect(r?.error).toMatch(/negative/);
  });

  it("receiving clears a pending refill request", async () => {
    await db.medOrder.update({ where: { id: order.id }, data: { refillRequested: new Date() } });
    await stockEvent(undefined, fd({ orderId: order.id, type: "RECEIVED", quantity: "30" }));
    const o = await db.medOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(o.quantityOnHand).toBe(50);
    expect(o.refillRequested).toBeNull();
  });
});

describe("handoff count", () => {
  it("passes when every count matches", async () => {
    const r = await submitShiftCount(undefined, fd({ [`count_${order.id}`]: "20", witnessUser: "witness", witnessPass: "pw123456" }));
    expect(r?.message).toMatch(/matched/);
  });

  it("needs a note for a mismatch and posts an important note", async () => {
    const f = { [`count_${order.id}`]: "19", witnessUser: "witness", witnessPass: "pw123456" };
    expect((await submitShiftCount(undefined, fd(f)))?.error).toMatch(/don't match/);
    const r = await submitShiftCount(undefined, fd({ ...f, note: "Checking with nurse" }));
    expect(r?.message).toMatch(/1 discrepanc/);
    expect(await db.shiftNote.count({ where: { priority: "HIGH" } })).toBe(1);
    expect((await db.shiftCount.findFirstOrThrow()).discrepancies).toBe(1);
  });

  it("records who takes the keys, either direction", async () => {
    const base = { [`count_${order.id}`]: "20", witnessUser: "witness", witnessPass: "pw123456" };
    await submitShiftCount(undefined, fd({ ...base, direction: "taking" }));
    let c = await db.shiftCount.findFirstOrThrow({ orderBy: { createdAt: "desc" }, include: { incoming: true } });
    expect(c.incoming.username).toBe("tech");
    await submitShiftCount(undefined, fd({ ...base, direction: "handing" }));
    c = await db.shiftCount.findFirstOrThrow({ orderBy: { createdAt: "desc" }, include: { incoming: true } });
    expect(c.incoming.username).toBe("witness");
  });
});
