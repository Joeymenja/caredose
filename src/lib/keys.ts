import "server-only";
import { db } from "./db";

/**
 * Who has the med keys in a house. There are no fixed shifts, so the controlled-med count
 * happens whenever the keys change hands: the person taking them is the holder until the next count.
 */
export async function keysHolder(homeId: string | null | undefined) {
  if (!homeId) return null;
  const last = await db.shiftCount.findFirst({ where: { homeId }, orderBy: { createdAt: "desc" }, include: { incoming: true, outgoing: true } });
  return last ? { user: last.incoming, from: last.outgoing, at: last.createdAt, discrepancies: last.discrepancies, countId: last.id } : null;
}

/** Controlled meds in a house, with the balance the count should find. */
export async function controlledForHome(homeId: string) {
  return db.medOrder.findMany({
    where: { controlled: true, status: { in: ["ACTIVE", "ON_HOLD"] }, resident: { homeId, status: { not: "DISCHARGED" } } },
    include: { resident: true },
    orderBy: [{ resident: { lastName: "asc" } }, { drugName: "asc" }],
  });
}
