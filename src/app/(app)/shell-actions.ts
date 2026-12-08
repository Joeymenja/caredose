"use server";

import { revalidatePath } from "next/cache";
import { assertUser } from "@/lib/auth";
import { homesFor, setActiveHomeCookie } from "@/lib/homes";
import { audit } from "@/lib/audit";

export async function switchHome(homeId: string) {
  const user = await assertUser();
  const homes = await homesFor(user);
  if (!homes.some((h) => h.id === homeId)) throw new Error("You aren't assigned to that home");
  await setActiveHomeCookie(homeId);
  await audit(user.id, "SWITCH_HOME", "Home", homeId);
  revalidatePath("/", "layout");
}

/** Chosen on the "Which house are you in?" screen right after sign-in. */
export async function pickHouse(homeId: string) {
  const { redirect } = await import("next/navigation");
  await switchHome(homeId);
  // Floor staff go straight to the med pass when there's nothing new to read.
  const user = await assertUser();
  if (["BHT", "MEDTECH"].includes(user.role)) {
    const { getCatchUp } = await import("@/lib/catchup");
    const c = await getCatchUp(user, homeId);
    if (!c.acks.length && !c.missed.length && !c.notes.length && !c.incidents.length) redirect("/pass");
  }
  redirect("/");
}

/** For offline sync: who is signed in on this tablet right now. */
export async function whoAmI() {
  const { getUser } = await import("@/lib/auth");
  const u = await getUser();
  return u?.id ?? null;
}
