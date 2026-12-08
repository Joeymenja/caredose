"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess, homesFor } from "@/lib/homes";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";
import { EVENT_KINDS } from "@/lib/calendar";



export async function saveEvent(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("notes");
    const homeId = String(form.get("homeId"));
    if (!(await homesFor(user)).some((h) => h.id === homeId)) return { error: "Pick one of your houses" };
    const kind = String(form.get("kind") ?? "ACTIVITY");
    if (!EVENT_KINDS[kind]) return { error: "Pick what kind of event it is" };
    const title = String(form.get("title") ?? "").trim();
    if (!title) return { error: "Give it a name" };
    const day = String(form.get("date") ?? "");
    const start = String(form.get("start") ?? "");
    if (!day || !start) return { error: "Pick the day and start time" };
    const startsAt = new Date(`${day}T${start}`);
    const end = String(form.get("end") ?? "");
    const endsAt = end ? new Date(`${day}T${end}`) : null;
    if (endsAt && endsAt <= startsAt) return { error: "The end time has to be after the start" };
    const residentId = String(form.get("residentId") ?? "") || null;
    if (residentId) await assertResidentAccess(user, residentId);
    if (kind === "APPOINTMENT" && !residentId) return { error: "Pick who the appointment is for" };
    const ev = await db.calendarEvent.create({
      data: {
        homeId, residentId, kind, title: title.slice(0, 140), startsAt, endsAt,
        location: String(form.get("location") ?? "").slice(0, 200), transport: String(form.get("transport") ?? "").slice(0, 200), notes: String(form.get("notes") ?? "").slice(0, 1000),
        createdById: user.id,
      },
    });
    await audit(user.id, "EVENT_ADDED", "CalendarEvent", ev.id, { kind, residentId, startsAt });
    revalidatePath("/", "layout");
    return { message: `Added "${title}"` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function cancelEvent(id: string) {
  const user = await assertUser("notes");
  const ev = await db.calendarEvent.findUnique({ where: { id } });
  if (!ev || !(await homesFor(user)).some((h) => h.id === ev.homeId)) throw new Error("Event not found");
  await db.calendarEvent.update({ where: { id }, data: { cancelledAt: new Date() } });
  await audit(user.id, "EVENT_CANCELLED", "CalendarEvent", id);
  revalidatePath("/", "layout");
}
