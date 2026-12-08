import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { can, type Permission } from "./roles";

const COOKIE = "cd_session";
const SESSION_HOURS = 12; // one long shift

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    const user = await db.user.findUnique({ where: { id: payload.sub } });
    return user && user.active ? user : null;
  } catch {
    return null;
  }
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
  if (!user) throw new Error("Not signed in");
  if (permission && !can(user.role, permission)) throw new Error("You don't have permission to do that");
  return user;
}

export async function checkPassword(username: string, password: string) {
  const user = await db.user.findUnique({ where: { username: username.trim().toLowerCase() } });
  if (!user || !user.active) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}

/** A second staff member confirms with their own credentials (counts, waste). */
export async function verifyWitness(username: string, password: string, notUserId: string) {
  const w = await checkPassword(username, password);
  if (!w) throw new Error("Witness username or password is wrong");
  if (w.id === notUserId) throw new Error("The witness must be a different staff member");
  if (!can(w.role, "witness")) throw new Error("That user can't witness counts");
  return w;
}
