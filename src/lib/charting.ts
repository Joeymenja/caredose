import "server-only";
import { db } from "./db";
import { currentShiftWindow } from "./schedule";

/** Care plan items to chart this shift, with what's already charted. */
export async function getShiftCharting(residentId?: string) {
  const { shift, shiftDate, label } = currentShiftWindow();
  const items = await db.carePlanItem.findMany({
    where: { active: true, resident: { status: { in: ["ACTIVE", "AWAY"] } }, ...(residentId ? { residentId } : {}) },
    include: { resident: true, entries: { where: { shift, shiftDate }, include: { user: true }, orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "asc" },
  });
  const thisShift = items.filter((i) => i.shifts.split(",").includes(shift));
  return { shift, label, shiftDate, items: thisShift };
}

export const isRequired = (frequency: string) => frequency === "EVERY_SHIFT" || frequency === "DAILY";
