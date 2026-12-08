import "server-only";
import { db } from "./db";
import { pendingAcks } from "./queries";
import { keysHolder } from "./keys";
import { addDays, PASS_WINDOW_MIN, slotsForDay, startOfDay } from "./schedule";

type U = { id: string; prevLoginAt?: Date | null };

/** The window "since you were last here" covers: your previous sign-in, at most 3 days back, at least 12 hours. */
export function catchUpSince(user: U, now = new Date()) {
  const floor = addDays(now, -3);
  const ceiling = new Date(now.getTime() - 12 * 3600000);
  const prev = user.prevLoginAt ?? ceiling;
  return prev < floor ? floor : prev > ceiling ? ceiling : prev;
}

/** Scheduled doses whose window has closed with nothing documented: not given, not refused, nothing. */
export async function missedDoses(homeId: string, from: Date, now = new Date()) {
  const orders = await db.medOrder.findMany({
    where: { type: "SCHEDULED", status: "ACTIVE", resident: { homeId, status: "ACTIVE" } },
    include: { resident: true, administrations: { where: { voidedAt: null, scheduledFor: { gte: from } }, select: { scheduledFor: true } } },
  });
  const passes = await db.leavePass.findMany({ where: { resident: { homeId }, OR: [{ returnedAt: null }, { returnedAt: { gte: from } }] } });
  const cutoff = now.getTime() - PASS_WINDOW_MIN * 60000;
  const out: { order: (typeof orders)[number]; time: Date }[] = [];
  for (const o of orders) {
    for (let d = startOfDay(from); d <= now; d = addDays(d, 1)) {
      for (const t of slotsForDay(o, d)) {
        if (t < from || t.getTime() > cutoff) continue;
        if (o.administrations.some((a) => a.scheduledFor?.getTime() === t.getTime())) continue;
        const away = passes.some((p) => p.residentId === o.residentId && p.departAt <= t && (!p.returnedAt || p.returnedAt > t));
        if (!away) out.push({ order: o, time: t });
      }
    }
  }
  return out.sort((a, b) => b.time.getTime() - a.time.getTime());
}

/** Everything a person walking in needs to know, most important first. */
export async function getCatchUp(user: U, homeId: string, now = new Date()) {
  const since = catchUpSince(user, now);
  const [acks, missed, prns, notTaken, passes, notes, incidents, keys, counts] = await Promise.all([
    pendingAcks(user.id, homeId),
    missedDoses(homeId, since, now),
    db.administration.findMany({
      where: { voidedAt: null, status: "GIVEN", scheduledFor: null, order: { type: "PRN" }, recordedAt: { gte: since }, resident: { homeId } },
      include: { order: true, resident: true, user: true, followUpBy: true }, orderBy: { recordedAt: "desc" },
    }),
    db.administration.findMany({
      where: { voidedAt: null, status: { not: "GIVEN" }, scheduledFor: { not: null }, recordedAt: { gte: since }, resident: { homeId } },
      include: { order: true, resident: true, user: true }, orderBy: { recordedAt: "desc" },
    }),
    db.leavePass.findMany({
      where: { resident: { homeId }, OR: [{ returnedAt: null }, { departAt: { gte: since } }, { returnedAt: { gte: since } }] },
      include: { resident: true, meds: true, outBy: true, inBy: true }, orderBy: { departAt: "desc" },
    }),
    db.shiftNote.findMany({
      where: { createdAt: { gte: since }, OR: [{ resident: { homeId } }, { residentId: null, user: { homes: { some: { homeId } } } }] },
      include: { user: true, resident: true }, orderBy: [{ priority: "asc" }, { createdAt: "desc" }], take: 20,
    }),
    db.incident.findMany({ where: { createdAt: { gte: since }, resident: { homeId } }, include: { resident: true, user: true }, orderBy: { createdAt: "desc" } }),
    keysHolder(homeId),
    db.shiftCount.findMany({ where: { homeId, createdAt: { gte: since } }, include: { incoming: true, outgoing: true }, orderBy: { createdAt: "desc" } }),
  ]);
  return { since, acks, missed, prns, notTaken, passes, notes, incidents, keys, counts };
}

/** Badge on "Catch up": things that need you to act (read a change, or see a missed dose). */
export async function catchUpCount(user: U, homeId: string | null | undefined, now = new Date()) {
  if (!homeId) return 0;
  const since = catchUpSince(user, now);
  const [acks, missed] = await Promise.all([pendingAcks(user.id, homeId), missedDoses(homeId, since, now)]);
  return acks.length + missed.length;
}
