"use server";

import { redirect } from "next/navigation";
import { checkPassword, checkPin, createSession, destroySession, getDeviceHomeId, getUser, renewSession, startMfa, pendingMfaUserId, clearMfa } from "@/lib/auth";
import { verifyTotp, openSecret } from "@/lib/totp";
import { mfaRequired } from "@/lib/roles";
import { setActiveHomeCookie } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";

export type LoginState = { error?: string; username?: string } | undefined;

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const res = await checkPassword(username, password);
  if (!res.ok) {
    await audit(null, "LOGIN_FAILED", "User", null, { username, method: "password" });
    return { error: res.error, username };
  }
  if (res.user.totpEnabled && res.user.totpSecret) {
    await startMfa(res.user.id);
    redirect("/login/code");
  }
  await createSession(res.user.id);
  await audit(res.user.id, "LOGIN", "User", res.user.id, { method: "password" });
  if (mfaRequired(res.user.role)) redirect("/account?mfa=1");
  redirect(res.user.pinHash ? "/houses" : "/account?setpin=1");
}

/** Second step: the 6-digit code from the person's authenticator app. Wrong codes count toward lockout. */
export async function loginCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const userId = await pendingMfaUserId();
  if (!userId) redirect("/login?expired=1");
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u || !u.active || !u.totpEnabled || !u.totpSecret) redirect("/login");
  if (u.lockedUntil && u.lockedUntil > new Date()) return { error: "Too many tries. Locked for a few minutes." };
  const code = String(formData.get("code") ?? "");
  if (!verifyTotp(openSecret(u.totpSecret), code)) {
    const failed = u.failedLogins + 1;
    await db.user.update({ where: { id: u.id }, data: { failedLogins: failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60000) : null } });
    await audit(null, "LOGIN_FAILED", "User", u.id, { method: "totp" });
    return { error: "That code didn't work. Codes change every 30 seconds; try the newest one." };
  }
  await db.user.update({ where: { id: u.id }, data: { failedLogins: 0, lockedUntil: null } });
  await clearMfa();
  await createSession(u.id);
  await audit(u.id, "LOGIN", "User", u.id, { method: "password+totp" });
  redirect(u.pinHash ? "/houses" : "/account?setpin=1");
}

/** Tap-your-name + PIN sign-in on a home's shared device. */
export async function pinLogin(userId: string, pin: string): Promise<{ error?: string }> {
  const deviceHome = await getDeviceHomeId();
  if (!deviceHome) return { error: "This device isn't set up for PIN sign-in. Use your password." };
  const member = await db.userHome.findUnique({ where: { userId_homeId: { userId, homeId: deviceHome } } });
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!member && u?.role !== "ADMIN") return { error: "You aren't assigned to this home." };
  const res = await checkPin(userId, pin);
  if (!res.ok) {
    await audit(null, "LOGIN_FAILED", "User", userId, { method: "pin" });
    return { error: res.error };
  }
  await createSession(res.user.id);
  await setActiveHomeCookie(deviceHome);
  await audit(res.user.id, "LOGIN", "User", res.user.id, { method: "pin", homeId: deviceHome });
  redirect("/houses");
}

export async function logout() {
  const user = await getUser();
  if (user) await audit(user.id, "LOGOUT", "User", user.id);
  await destroySession();
  redirect("/login");
}

/** Hand the device to the next person: sign out and go straight back to the staff picker. */
export async function lockAndSwitch(reason: "switch" | "idle" = "switch") {
  const user = await getUser();
  if (user) await audit(user.id, reason === "idle" ? "AUTO_SIGNOUT" : "LOGOUT", "User", user.id, { reason });
  await destroySession();
  redirect(reason === "idle" ? "/login?idle=1" : "/login");
}

/** Called by the browser while staff are active, to keep the idle timer from signing them out. */
export async function heartbeat() {
  return renewSession();
}
