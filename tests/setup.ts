import { vi } from "vitest";
import { session } from "./helpers";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));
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
    verifyWitness: async (username: string, password: string, notUserId: string) => {
      const w = await db.user.findUnique({ where: { username } });
      if (!w || !(await bcrypt.compare(password, w.passwordHash))) throw new Error("Witness username or password is wrong");
      if (w.id === notUserId) throw new Error("The witness must be a different staff member");
      return w;
    },
  };
});

