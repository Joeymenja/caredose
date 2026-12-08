import "server-only";
import { db } from "./db";
import { addDays, prnEligibility, slotsForDay, slotState, startOfDay, type SlotState } from "./schedule";

/** Hours of yesterday's doses that still show on the pass (so a night shift sees doses from before midnight). */
const CARRYOVER_HOURS = 8;

/** Scheduled times to show on today's pass: all of today plus the last few hours of yesterday. */
function passSlots(order: Parameters<typeof slotsForDay>[0], now: Date) {
  const cutoff = now.getTime() - CARRYOVER_HOURS * 3600000;
  const y = slotsForDay(order, addDays(now, -1)).filter((t) => t.getTime() >= cutoff);
  return [...y, ...slotsForDay(order, now)];
}

export type Slot = {
  orderId: string;
  time: Date;
  state: SlotState;
  adminId?: string;
};

const LIVE_ORDER = { status: { in: ["ACTIVE", "ON_HOLD"] } };

/** Today's pass status for every current resident. Drives the dashboard, nav badges and pass list. */
export async function getPassBoard(now = new Date()) {
  const dayStart = addDays(startOfDay(now), -1);
  const dayEnd = addDays(startOfDay(now), 1);
  const residents = await db.resident.findMany({
    where: { status: { in: ["ACTIVE", "AWAY"] } },
    orderBy: [{ wing: "asc" }, { room: "asc" }],
    include: {
      orders: { where: LIVE_ORDER },
      administrations: { where: { voidedAt: null, scheduledFor: { gte: dayStart, lt: dayEnd } } },
    },
  });

  const followUps = await db.administration.findMany({
    where: { voidedAt: null, status: "GIVEN", followUpDueAt: { not: null, lte: now }, followUpAt: null, resident: { status: { not: "DISCHARGED" } } },
    include: { order: true, resident: true },
    orderBy: { followUpDueAt: "asc" },
  });

  const lowStock = await db.medOrder.count({
    where: { status: "ACTIVE", quantityOnHand: { lte: db.medOrder.fields.refillThreshold }, refillRequested: null },
  });

  const rows = residents.map((r) => {
    const slots: Slot[] = [];
    for (const o of r.orders) {
      for (const t of passSlots(o, now)) {
        const admin = r.administrations.find((a) => a.orderId === o.id && a.scheduledFor?.getTime() === t.getTime());
        slots.push({ orderId: o.id, time: t, state: slotState(t, admin, o.status, now), adminId: admin?.id });
      }
    }
    slots.sort((a, b) => a.time.getTime() - b.time.getTime());
    const away = r.status === "AWAY";
    const due = away ? 0 : slots.filter((s) => s.state === "DUE").length;
    const late = away ? 0 : slots.filter((s) => s.state === "LATE").length;
    const done = slots.filter((s) => !["UPCOMING", "DUE", "LATE", "ON_HOLD"].includes(s.state)).length;
    const next = slots.find((s) => s.state === "UPCOMING");
    return { resident: r, slots, due, late, done, total: slots.length, next };
  });

  return {
    rows,
    followUps,
    totals: {
      due: rows.reduce((n, r) => n + r.due, 0),
      late: rows.reduce((n, r) => n + r.late, 0),
      given: rows.reduce((n, r) => n + r.done, 0),
      scheduled: rows.reduce((n, r) => n + r.total, 0),
      followUps: followUps.length,
      lowStock,
    },
  };
}

/** Everything needed to pass meds to one resident today. */
export async function getResidentPass(residentId: string, now = new Date()) {
  const dayStart = addDays(startOfDay(now), -1);
  const resident = await db.resident.findUnique({
    where: { id: residentId },
    include: {
      orders: { where: LIVE_ORDER, orderBy: [{ type: "desc" }, { drugName: "asc" }] },
    },
  });
  if (!resident) return null;

  const admins = await db.administration.findMany({
    where: {
      residentId,
      voidedAt: null,
      OR: [{ scheduledFor: { gte: dayStart, lt: addDays(startOfDay(now), 1) } }, { scheduledFor: null, recordedAt: { gte: addDays(now, -2) } }],
    },
    include: { user: true, followUpBy: true },
    orderBy: { recordedAt: "desc" },
  });

  const scheduled = resident.orders
    .filter((o) => o.type === "SCHEDULED")
    .flatMap((o) =>
      passSlots(o, now).map((t) => {
        const admin = admins.find((a) => a.orderId === o.id && a.scheduledFor?.getTime() === t.getTime());
        return { order: o, time: t, state: slotState(t, admin, o.status, now), admin };
      }),
    )
    .sort((a, b) => a.time.getTime() - b.time.getTime() || a.order.drugName.localeCompare(b.order.drugName));

  const prn = resident.orders
    .filter((o) => o.type === "PRN")
    .map((o) => {
      const history = admins.filter((a) => a.orderId === o.id && a.scheduledFor === null);
      const given = history.filter((a) => a.status === "GIVEN").map((a) => a.recordedAt);
      return { order: o, history, eligibility: o.status === "ON_HOLD" ? { ok: false, reason: "Order on hold" } : prnEligibility(o, given, now) };
    });

  return { resident, scheduled, prn };
}
