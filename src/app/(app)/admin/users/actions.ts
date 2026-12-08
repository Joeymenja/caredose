"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { ROLES } from "@/lib/roles";
import type { FormState } from "@/components/action-form";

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
    if (await db.user.findUnique({ where: { username: d.username } })) return { error: "That username is taken" };
    const u = await db.user.create({
      data: { name: d.name, initials: d.initials.toUpperCase(), username: d.username, role: d.role, passwordHash: await bcrypt.hash(d.password, 10) },
    });
    await audit(admin.id, "USER_CREATED", "User", u.id, { username: u.username, role: u.role });
    revalidatePath("/admin/users");
    return { message: `Created ${u.username}` };
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : "Error" };
  }
}

export async function updateUser(_: FormState, form: FormData): Promise<FormState> {
  try {
    const admin = await assertUser("manageUsers");
    const id = String(form.get("id"));
    const role = z.enum(ROLES).parse(form.get("role"));
    const active = form.get("active") === "on";
    const password = String(form.get("password") ?? "");
    if (id === admin.id && (!active || role !== "ADMIN")) return { error: "You can't remove your own admin access" };
    if (password && password.length < 8) return { error: "Password must be at least 8 characters" };
    await db.user.update({
      where: { id },
      data: { role, active, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
    });
    await audit(admin.id, "USER_UPDATED", "User", id, { role, active, passwordReset: !!password });
    revalidatePath("/admin/users");
    return { message: "Saved" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Error" };
  }
}
