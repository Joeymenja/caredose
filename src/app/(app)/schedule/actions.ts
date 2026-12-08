"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { homesFor } from "@/lib/homes";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

/** Put someone on the staff schedule. Overnights end the next morning. */
export async function saveShift(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("manageTraining");
    const homeId = String(form.get("homeId"));
    if (!(await homesFor(user)).some((h) => h.id === homeId)) return { error: "Pick one of your houses" };
    const userId = String(form.get("userId") ?? "");
    const staff = await db.user.findFirst({ where: { id: userId, active: true } });
    if (!staff) return { error: "Pick who's working" };
    const day = String(form.get("date") ?? "");
    const start = String(form.get("start") ?? "");
    const end = String(form.get("end") ?? "");
    if (!day || !start || !end) return { error: "Pick the day, start and end" };
    const startsAt = new Date(`${day}T${start}`);
    let endsAt = new Date(`${day}T${end}`);
    if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86400000); // overnight
    if (endsAt.getTime() - startsAt.getTime() > 24 * 3600000) return { error: "A shift can't be longer than 24 hours" };
    const overlap = await db.staffShift.findFirst({ where: { userId, cancelledAt: null, startsAt: { lt: endsAt }, endsAt: { gt: startsAt } }, include: { home: true } });
    if (overlap) return { error: `${staff.name} is already scheduled then at ${overlap.home.name}` };
    const repeat = Math.min(Math.max(Number(form.get("repeat") ?? 1), 1), 14);
    for (let i = 0; i < repeat; i++) {
      const s = await db.staffShift.create({
        data: { homeId, userId, startsAt: new Date(startsAt.getTime() + i * 86400000), endsAt: new Date(endsAt.getTime() + i * 86400000), note: String(form.get("note") ?? "").slice(0, 200), createdById: user.id },
      });
      await audit(user.id, "SHIFT_ADDED", "StaffShift", s.id, { userId, homeId });
    }
    revalidatePath("/schedule");
    return { message: repeat > 1 ? `Scheduled ${staff.name} for ${repeat} days` : `Scheduled ${staff.name}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function cancelShift(id: string) {
  const user = await assertUser("manageTraining");
  const s = await db.staffShift.findUnique({ where: { id } });
  if (!s || !(await homesFor(user)).some((h) => h.id === s.homeId)) throw new Error("Shift not found");
  await db.staffShift.update({ where: { id }, data: { cancelledAt: new Date() } });
  await audit(user.id, "SHIFT_CANCELLED", "StaffShift", id);
  revalidatePath("/schedule");
}
