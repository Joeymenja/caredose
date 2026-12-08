"use server";

import { redirect } from "next/navigation";
import { checkPassword, createSession, destroySession, getUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function login(_prev: { error?: string; username?: string } | undefined, formData: FormData) {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const user = await checkPassword(username, password);
  if (!user) {
    await audit(null, "LOGIN_FAILED", "User", null, { username });
    return { error: "Wrong username or password", username };
  }
  await createSession(user.id);
  await audit(user.id, "LOGIN", "User", user.id);
  redirect("/");
}

export async function logout() {
  const user = await getUser();
  if (user) await audit(user.id, "LOGOUT", "User", user.id);
  await destroySession();
  redirect("/login");
}
