"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ROLES } from "@/lib/roles";
import type { FormState } from "@/components/action-form";

const errMsg = (e: unknown) => (e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "Error");

export async function createUser(_: FormState, form: FormData): Promise<FormState> {
  try {
    const admin = await assertUser("manageUsers");
    const d = z
      .object({
        name: z.string().trim().min(1, "Name is required"),
        initials: z.string().trim().min(2, "Initials need 2-3 letters").max(3),
        username: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,30}$/, "Username: 3-30 letters, numbers, . _ -"),
        password: z.string().min(8, "Password must be at least 8 characters"),
        role: z.enum(ROLES),
      })
      .parse(Object.fromEntries(form));
    const homes = form.getAll("homes").map(String);
    if (await db.user.findUnique({ where: { username: d.username } })) return { error: "That username is taken" };
    const u = await db.user.create({
      data: {
        name: d.name, initials: d.initials.toUpperCase(), username: d.username, role: d.role, passwordHash: await bcrypt.hash(d.password, 10),
        homes: { create: homes.map((homeId) => ({ homeId })) },
      },
    });
    await audit(admin.id, "USER_CREATED", "User", u.id, { username: u.username, role: u.role, homes });
    revalidatePath("/admin/users");
    return { message: `Created ${u.username}. They'll choose a PIN the first time they sign in.` };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
  try {
    const admin = await assertUser("manageUsers");
    const id = String(form.get("id"));
    const role = z.enum(ROLES).parse(form.get("role"));
    const active = form.get("active") === "on";
    const canEnterOrders = form.get("canEnterOrders") === "on";
    const password = String(form.get("password") ?? "");
    const homes = form.getAll("homes").map(String);
    if (id === admin.id && (!active || role !== "ADMIN")) return { error: "You can't remove your own admin access" };
    if (password && password.length < 8) return { error: "Password must be at least 8 characters" };
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { role, active, canEnterOrders, ...(password ? { passwordHash: await bcrypt.hash(password, 10), failedLogins: 0, lockedUntil: null } : {}) } });
      await tx.userHome.deleteMany({ where: { userId: id } });
      for (const homeId of homes) await tx.userHome.create({ data: { userId: id, homeId } });
      await audit(admin.id, "USER_UPDATED", "User", id, { role, active, canEnterOrders, passwordReset: !!password, homes }, tx);
    });
    revalidatePath("/admin/users");
    return { message: "Saved" };
  } catch (e) {
    return { error: errMsg(e) };
  }
}

export async function unlockUser(id: string, clearPin = false) {
  const admin = await assertUser("manageUsers");
  await db.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null, ...(clearPin ? { pinHash: null } : {}) } });
  await audit(admin.id, clearPin ? "USER_PIN_RESET" : "USER_UNLOCKED", "User", id);
  revalidatePath("/admin/users");
}
