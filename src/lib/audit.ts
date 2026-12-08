import { db } from "./db";
import type { Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient | typeof db;

/** Append-only audit trail. Every write in the app should call this. */
export async function audit(
  userId: string | null,
  action: string,
  entity: string,
  entityId?: string | null,
  details?: unknown,
  tx: Tx = db,
) {
  await tx.auditLog.create({
    data: {
      userId,
      action,
      entity,
      entityId: entityId ?? null,
      details: details === undefined ? null : JSON.stringify(details),
    },
  });
}
