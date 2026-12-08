import { db } from "@/lib/db";
import { can } from "@/lib/roles";

/** Conversations with something the user hasn't read yet. */
export async function unreadThreads(userId: string) {
  const mine = await db.threadMember.findMany({
    where: { userId },
    select: { lastReadAt: true, thread: { select: { lastAt: true, messages: { orderBy: { createdAt: "desc" }, take: 1, select: { fromId: true } } } } },
  });
  return mine.filter((m) => m.thread.messages[0]?.fromId !== userId && (!m.lastReadAt || m.lastReadAt < m.thread.lastAt)).length;
}

/** Staff the sender may message: anyone active who shares a house with them (admins: everyone). */
export async function messageableIds(user: { id: string; role: string; homes: { homeId: string }[] }) {
  const users = await db.user.findMany({
    where: { active: true, id: { not: user.id }, ...(can(user.role, "allHomes") ? {} : { homes: { some: { homeId: { in: user.homes.map((h) => h.homeId) } } } }) },
    select: { id: true },
  });
  return new Set(users.map((u) => u.id));
}

