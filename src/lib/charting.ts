import "server-only";
import { db } from "./db";
import { currentShiftWindow } from "./schedule";

/** Care plan items to chart in the current part of the day (morning / evening / overnight), with what's already charted. */
export async function getShiftCharting(residentId?: string, homeId?: string | null) {
  const { shift, shiftDate, label } = currentShiftWindow();
  const items = await db.carePlanItem.findMany({
    where: { active: true, resident: { status: { in: ["ACTIVE", "AWAY"] }, ...(homeId !== undefined ? { homeId: homeId ?? "__none__" } : {}) }, ...(residentId ? { residentId } : {}) },
    include: { resident: true, entries: { where: { shift, shiftDate }, include: { user: true }, orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "asc" },
  });
  const thisShift = items.filter((i) => i.shifts.split(",").includes(shift));
  return { shift, label, shiftDate, items: thisShift };
}

export const isRequired = (frequency: string) => frequency === "EVERY_SHIFT" || frequency === "DAILY";
