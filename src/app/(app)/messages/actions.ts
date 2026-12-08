"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { assertUser } from "@/lib/auth";
import { assertResidentAccess } from "@/lib/homes";
import { audit } from "@/lib/audit";
import { messageableIds } from "@/lib/messages";
import type { FormState } from "@/components/action-form";

export async function startThread(_: FormState, form: FormData): Promise<FormState> {
  let id: string;
  try {
    const user = await assertUser("notes");
    const to = form.getAll("to").map(String);
    if (!to.length) return { error: "Pick who it's for" };
    const allowed = await messageableIds(user);
    if (to.some((t) => !allowed.has(t))) return { error: "You can only message staff in your houses" };
    const body = String(form.get("body") ?? "").trim();
    if (!body) return { error: "Write a message" };
    if (body.length > 4000) return { error: "Keep it under 4000 characters" };
    const subject = String(form.get("subject") ?? "").trim().slice(0, 140) || body.slice(0, 60);
    const residentId = String(form.get("residentId") ?? "") || null;
    if (residentId) await assertResidentAccess(user, residentId);
    const now = new Date();
    const t = await db.messageThread.create({
      data: {
        subject, residentId, lastAt: now,
        members: { create: [{ userId: user.id, lastReadAt: now }, ...to.map((userId) => ({ userId }))] },
        messages: { create: { fromId: user.id, body, createdAt: now } },
      },
    });
    id = t.id;
    await audit(user.id, "MESSAGE_SENT", "MessageThread", t.id, { to, residentId });
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
  revalidatePath("/", "layout");
  redirect(`/messages/${id}`);
}

export async function reply(_: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await assertUser("notes");
    const threadId = String(form.get("threadId"));
    const member = await db.threadMember.findUnique({ where: { threadId_userId: { threadId, userId: user.id } } });
    if (!member) return { error: "You aren't in this conversation" };
    const body = String(form.get("body") ?? "").trim();
    if (!body) return { error: "Write a reply" };
    if (body.length > 4000) return { error: "Keep it under 4000 characters" };
    const now = new Date();
    await db.$transaction([
      db.message.create({ data: { threadId, fromId: user.id, body, createdAt: now } }),
      db.messageThread.update({ where: { id: threadId }, data: { lastAt: now } }),
      db.threadMember.update({ where: { id: member.id }, data: { lastReadAt: now } }),
    ]);
    await audit(user.id, "MESSAGE_SENT", "MessageThread", threadId);
    revalidatePath("/", "layout");
    return { message: "Sent" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Something went wrong" };
  }
}
