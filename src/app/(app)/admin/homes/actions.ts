"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser, setDeviceHome } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

const HomeSchema = z.object({
  name: z.string().trim().min(2, "Name the home").max(120),
  type: z.enum(["BHRF", "ALH", "DDD", "SOBER", "OTHER"]),
  licenseNumber: z.string().trim().max(60).default(""),
  address: z.string().trim().max(200).default(""),
  phone: z.string().trim().max(40).default(""),
  beds: z.coerce.number().int().min(1).max(500),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#2f7358"),
});

export async function saveHome(_: FormState, form: FormData): Promise<FormState> {
  try {
    const admin = await assertUser("manageUsers");
    const id = String(form.get("id") ?? "");
    const d = HomeSchema.parse(Object.fromEntries(form));
    if (id) {
      await db.home.update({ where: { id }, data: { ...d, active: form.get("active") === "on" } });
      await audit(admin.id, "HOME_UPDATED", "Home", id, d);
    } else {
      const h = await db.home.create({ data: d });
      await db.userHome.create({ data: { userId: admin.id, homeId: h.id } });
      await audit(admin.id, "HOME_CREATED", "Home", h.id, d);
    }
    revalidatePath("/", "layout");
    return { message: "Saved" };
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "Error" };
  }
}

/** Register this browser as a home's shared med-room tablet: the sign-in screen will show that home's staff. */
export async function registerDevice(homeId: string | null) {
  const admin = await assertUser("manageUsers");
  if (homeId) await db.home.findUniqueOrThrow({ where: { id: homeId } });
  await setDeviceHome(homeId);
  await audit(admin.id, homeId ? "DEVICE_REGISTERED" : "DEVICE_UNREGISTERED", "Home", homeId);
  revalidatePath("/admin/homes");
}
