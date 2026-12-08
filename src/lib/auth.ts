import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import type { User } from "@prisma/client";
import { db } from "./db";
import { can, NEEDS_MED_TRAINING, type Permission } from "./roles";

const COOKIE = "cd_session";
const DEVICE_COOKIE = "cd_device";
/** Signed out after this much inactivity. The browser also locks itself (IdleGuard). */
export const IDLE_MINUTES = 15;
/** Hard cap on one sign-in, however active. */
const MAX_SESSION_HOURS = 12;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

async function writeSession(userId: string, authTime: number) {
  const token = await new SignJWT({ sub: userId, at: authTime })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${IDLE_MINUTES}m`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: IDLE_MINUTES * 60,
  });
}

export async function createSession(userId: string) {
  await writeSession(userId, Math.floor(Date.now() / 1000));
}

/** Slide the idle window forward while someone is actively using the app. */
export async function renewSession() {
  const s = await readSession();
  if (!s) return false;
  await writeSession(s.sub, s.at);
  return true;
}

async function readSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const at = Number(payload.at ?? payload.iat ?? 0);
    if (!payload.sub || Date.now() / 1000 - at > MAX_SESSION_HOURS * 3600) return null;
    return { sub: payload.sub, at };
  } catch {
    return null;
  }
}

/**
 * Two-step sign-in: after a correct password, a 5-minute "half signed in" cookie remembers who
 * is entering their code. It grants nothing on its own.
 */
const MFA_COOKIE = "cd_mfa";
export async function startMfa(userId: string) {
  const token = await new SignJWT({ sub: userId, mfa: true }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("5m").sign(secret());
  (await cookies()).set(MFA_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 300 });
}
export async function pendingMfaUserId() {
  const token = (await cookies()).get(MFA_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload.mfa && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
export async function clearMfa() {
  (await cookies()).delete(MFA_COOKIE);
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser() {
  const s = await readSession();
  if (!s) return null;
  const user = await db.user.findUnique({ where: { id: s.sub }, include: { homes: { include: { home: true } } } });
  return user && user.active ? user : null;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/** For pages: redirect to login, or to home if the role lacks permission. */
export async function requireUser(permission?: Permission) {
  const user = await getUser();
  if (!user) redirect("/login");
  if (permission && !can(user.role, permission)) redirect("/?denied=1");
  return user;
}

/** For server actions: throw instead of redirecting. */
export async function assertUser(permission?: Permission) {
  const user = await getUser();
  if (!user) throw new Error("You were signed out. Sign in again to continue.");
  if (permission && !can(user.role, permission)) throw new Error("You don't have permission to do that");
  return user;
}

export type LoginResult = { ok: true; user: User } | { ok: false; error: string };

/** Shared lockout bookkeeping for password and PIN sign-in. */
async function verify(user: User | null, secretOk: (u: User) => Promise<boolean>, wrongMsg: string): Promise<LoginResult> {
  if (!user || !user.active) return { ok: false, error: wrongMsg };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    return { ok: false, error: `Too many wrong tries. Locked for ${mins} more minute${mins === 1 ? "" : "s"}, or ask an admin to unlock.` };
  }
  if (await secretOk(user)) {
    const u = await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date(), prevLoginAt: user.lastLoginAt } });
    return { ok: true, user: u };
  }
  const failed = user.failedLogins + 1;
  const lock = failed >= MAX_FAILED;
  await db.user.update({
    where: { id: user.id },
    data: { failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
  });
  if (lock) return { ok: false, error: `Too many wrong tries. Locked for ${LOCK_MINUTES} minutes.` };
  const left = MAX_FAILED - failed;
  return { ok: false, error: `${wrongMsg}. ${left} ${left === 1 ? "try" : "tries"} left before lockout.` };
}

export async function checkPassword(username: string, password: string) {
  const user = await db.user.findUnique({ where: { username: username.trim().toLowerCase() } });
  return verify(user, (u) => bcrypt.compare(password, u.passwordHash), "Wrong username or password");
}

export async function checkPin(userId: string, pin: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (user && !user.pinHash) return { ok: false, error: "No PIN set yet. Use your password, then set a PIN." } as LoginResult;
  return verify(user, (u) => bcrypt.compare(pin, u.pinHash ?? ""), "Wrong PIN");
}

export function validPin(pin: string) {
  return /^\d{4,6}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !"0123456789".includes(pin) && !"9876543210".includes(pin);
}

/**
 * A second staff member confirms with their own credentials (counts, waste, pass returns).
 * Accepts a PIN or a password in the same field.
 */
export async function verifyWitness(username: string, secretValue: string, notUserId: string) {
  const w = await db.user.findUnique({ where: { username: username.trim().toLowerCase() } });
  if (!w || !w.active) throw new Error("Witness not found");
  const ok = (w.pinHash && /^\d{4,6}$/.test(secretValue) && (await bcrypt.compare(secretValue, w.pinHash))) || (await bcrypt.compare(secretValue, w.passwordHash));
  if (!ok) throw new Error("Witness PIN or password is wrong");
  if (w.id === notUserId) throw new Error("The witness must be a different staff member");
  if (!can(w.role, "witness")) throw new Error("That user can't witness counts");
  return w;
}

/** Current medication-assistance training, required for BHTs/caregivers before signing doses. */
export async function medTrainingStatus(user: { id: string; role: string }, now = new Date()) {
  if (!NEEDS_MED_TRAINING.includes(user.role)) return { required: false as const, ok: true, record: null };
  const record = await db.trainingRecord.findFirst({ where: { userId: user.id, kind: "MED_ASSIST" }, orderBy: { completedAt: "desc" } });
  const ok = !!record && (!record.expiresAt || record.expiresAt > now);
  return { required: true as const, ok, record };
}

export async function assertCanAdminister() {
  const user = await assertUser("administer");
  const t = await medTrainingStatus(user);
  if (!t.ok) throw new Error("Your medication assistance training is missing or expired. Ask your manager to update your training record.");
  return user;
}

// ---- Shared device: a tablet registered to one home shows that home's staff for PIN sign-in ----

export async function setDeviceHome(homeId: string | null) {
  const jar = await cookies();
  if (!homeId) return jar.delete(DEVICE_COOKIE);
  const token = await new SignJWT({ home: homeId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("365d").sign(secret());
  jar.set(DEVICE_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 365 * 86400 });
}

export async function getDeviceHomeId() {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return typeof payload.home === "string" ? payload.home : null;
  } catch {
    return null;
  }
}
