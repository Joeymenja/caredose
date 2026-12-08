"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { assertUser, validPin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { FormState } from "@/components/action-form";
import { revalidatePath } from "next/cache";
import { mfaRequired } from "@/lib/roles";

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

// ---------- Two-step sign-in (authenticator app) ----------

/** Make a new key and keep it unconfirmed until the person types a working code. */
export async function startTotp(): Promise<FormState> {
  const user = await assertUser();
  const { newTotpSecret, sealSecret } = await import("@/lib/totp");
  await db.user.update({ where: { id: user.id }, data: { totpSecret: sealSecret(newTotpSecret()), totpEnabled: false } });
  revalidatePath("/account");
  return { message: "Scan the code below with your authenticator app." };
}

export async function confirmTotp(_: FormState, form: FormData): Promise<FormState> {
  const user = await assertUser();
  const { verifyTotp, openSecret } = await import("@/lib/totp");
  if (!user.totpSecret) return { error: "Start setup first" };
  if (!verifyTotp(openSecret(user.totpSecret), String(form.get("code") ?? ""))) return { error: "That code didn't work. Try the newest one." };
  await db.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
  await audit(user.id, "MFA_ENABLED", "User", user.id);
  revalidatePath("/account");
  return { message: "Two-step sign-in is on. Password sign-ins will ask for a code from now on." };
}

export async function disableTotp(_: FormState, form: FormData): Promise<FormState> {
  const user = await assertUser();
  if (!(await bcrypt.compare(String(form.get("current") ?? ""), user.passwordHash))) return { error: "Password is wrong" };
  if (mfaRequired(user.role)) return { error: "Your role must use two-step sign-in. Ask an admin if you lost your phone." };
  await db.user.update({ where: { id: user.id }, data: { totpEnabled: false, totpSecret: null } });
  await audit(user.id, "MFA_DISABLED", "User", user.id);
  revalidatePath("/account");
  return { message: "Two-step sign-in is off." };
}
