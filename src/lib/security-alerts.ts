import "server-only";
import { db } from "./db";

/** For administrators: failed sign-ins in the last day and accounts locked right now. */
export async function signInProblems(now = new Date()) {
  const since = new Date(now.getTime() - 24 * 3600000);
  const failed = await db.auditLog.count({ where: { action: "LOGIN_FAILED", createdAt: { gte: since } } });
  const locked = await db.user.findMany({ where: { lockedUntil: { gt: now } }, select: { id: true, name: true } });
  return { failed, locked };
}
