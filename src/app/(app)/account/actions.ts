"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { assertUser, validPin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";

export async function setPin(_: FormState, form: FormData): Promise<FormState> {
  const user = await assertUser();
  const pin = String(form.get("pin") ?? "");
  const again = String(form.get("pin2") ?? "");
  if (!validPin(pin)) return { error: "Use 4 to 6 digits, and avoid easy ones like 1111 or 1234" };
  if (pin !== again) return { error: "The two PINs don't match" };
  await db.user.update({ where: { id: user.id }, data: { pinHash: await bcrypt.hash(pin, 10) } });
  await audit(user.id, "PIN_SET", "User", user.id);
  return { message: "PIN saved. Next time, tap your name on the home tablet and enter it." };
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await assertUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (!(await bcrypt.compare(current, user.passwordHash))) return { error: "Current password is wrong" };
  if (next.length < 10) return { error: "New password must be at least 10 characters" };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
  await audit(user.id, "PASSWORD_CHANGED", "User", user.id);
  return { message: "Password changed" };
}
