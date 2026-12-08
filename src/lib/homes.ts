import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { can } from "./roles";
import type { SessionUser } from "./auth";

const HOME_COOKIE = "cd_home";

export const HOME_TYPES: Record<string, { label: string; short: string; residentWord: string; staffWord: string; assistWord: string }> = {
  BHRF: { label: "Behavioral health residential facility", short: "BHRF", residentWord: "resident", staffWord: "BHT", assistWord: "Taken" },
  ALH: { label: "Assisted living home", short: "Assisted living", residentWord: "resident", staffWord: "caregiver", assistWord: "Given" },
  DDD: { label: "DDD group home", short: "DDD group home", residentWord: "member", staffWord: "DSP", assistWord: "Taken" },
  SOBER: { label: "Sober living / recovery home", short: "Recovery home", residentWord: "resident", staffWord: "house manager", assistWord: "Taken" },
  OTHER: { label: "Other residential setting", short: "Residential", residentWord: "resident", staffWord: "staff", assistWord: "Given" },
};

/** Homes this user may work in. Admins see every active home. */
export async function homesFor(user: SessionUser) {
  if (can(user.role, "allHomes")) return db.home.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return user.homes.map((h) => h.home).filter((h) => h.active).sort((a, b) => a.name.localeCompare(b.name));
}

/** The home the user is working in right now (chosen in the sidebar, remembered per browser). */
export async function getActiveHome(user: SessionUser) {
  const homes = await homesFor(user);
  const wanted = (await cookies()).get(HOME_COOKIE)?.value;
  return homes.find((h) => h.id === wanted) ?? homes[0] ?? null;
}

export async function setActiveHomeCookie(homeId: string) {
  (await cookies()).set(HOME_COOKIE, homeId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 365 * 86400, secure: process.env.NODE_ENV === "production" });
}

/** Prisma filter for residents in the active home. */
export function inHome(homeId: string | undefined | null) {
  return homeId ? { homeId } : { homeId: "__none__" };
}

/** Throws unless the user may see this resident (their home is one of the user's homes). */
export async function assertResidentAccess(user: SessionUser, residentId: string) {
  const r = await db.resident.findUnique({ where: { id: residentId }, select: { homeId: true } });
  if (!r) throw new Error("Resident not found");
  if (can(user.role, "allHomes")) return;
  if (!user.homes.some((h) => h.homeId === r.homeId)) throw new Error("That resident is in a home you aren't assigned to");
}

/** For pages: 404 unless the user may see this resident. */
export async function requireResidentAccess(user: SessionUser, residentId: string) {
  const { notFound } = await import("next/navigation");
  try {
    await assertResidentAccess(user, residentId);
  } catch {
    notFound();
  }
}
