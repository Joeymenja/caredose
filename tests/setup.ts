import { vi } from "vitest";
import { session } from "./helpers";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/headers", () => {
  const jar = new Map<string, string>();
  return { cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v), delete: (k: string) => void jar.delete(k) }) };
});
vi.mock("@/lib/auth", async () => {
  const { can } = await import("@/lib/roles");
  const bcrypt = (await import("bcryptjs")).default;
  const { db } = await import("@/lib/db");
  return {
    assertUser: async (perm?: string) => {
      if (!session.user) throw new Error("Not signed in");
      if (perm && !can(session.user.role, perm as never)) throw new Error("You don't have permission to do that");
      return session.user;
    },
    assertCanAdminister: async () => {
      if (!session.user) throw new Error("Not signed in");
      if (!can(session.user.role, "administer")) throw new Error("You don't have permission to do that");
      if (["BHT", "MEDTECH"].includes(session.user.role)) {
        const t = await db.trainingRecord.findFirst({ where: { userId: session.user.id, kind: "MED_ASSIST" }, orderBy: { completedAt: "desc" } });
        if (!t || (t.expiresAt && t.expiresAt < new Date())) throw new Error("Your medication assistance training is missing or expired.");
      }
      return session.user;
    },
    verifyWitness: async (username: string, password: string, notUserId: string) => {
      const w = await db.user.findUnique({ where: { username } });
      const ok = w && ((w.pinHash && (await bcrypt.compare(password, w.pinHash))) || (await bcrypt.compare(password, w.passwordHash)));
      if (!w || !ok) throw new Error("Witness PIN or password is wrong");
      if (w.id === notUserId) throw new Error("The witness must be a different staff member");
      return w;
    },
  };
});

