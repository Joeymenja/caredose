import { describe, it, expect, beforeEach, vi } from "vitest";
import { db } from "@/lib/db";
import { resetDb, makeUser } from "./helpers";

// The rest of the suite mocks auth; these tests exercise the real PIN and lockout logic.
const real = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");

beforeEach(async () => {
  await resetDb();
});

describe("PIN sign-in", () => {
  it("rejects easy PINs", () => {
    for (const bad of ["1111", "1234", "9876", "12", "1234567", "abcd"]) expect(real.validPin(bad)).toBe(false);
    for (const good of ["2580", "7391", "040519"]) expect(real.validPin(good)).toBe(true);
  });

  it("locks the account after 5 wrong PINs, even if the 6th is right", async () => {
    const u = await makeUser("marcus", "BHT", { pin: "2580" });
    for (let i = 0; i < 4; i++) expect(await real.checkPin(u.id, "0000")).toMatchObject({ ok: false, error: expect.stringContaining("left") });
    expect(await real.checkPin(u.id, "0000")).toMatchObject({ ok: false, error: expect.stringContaining("Locked") });
    expect(await real.checkPin(u.id, "2580")).toMatchObject({ ok: false, error: expect.stringContaining("Locked") });
    await db.user.update({ where: { id: u.id }, data: { lockedUntil: null } });
    expect(await real.checkPin(u.id, "2580")).toMatchObject({ ok: true });
  });

  it("resets the counter after a successful sign-in", async () => {
    const u = await makeUser("luis", "BHT", { pin: "7391" });
    await real.checkPin(u.id, "0000");
    await real.checkPin(u.id, "0000");
    expect((await real.checkPin(u.id, "7391")).ok).toBe(true);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).failedLogins).toBe(0);
  });

  it("won't sign in a deactivated account", async () => {
    const u = await makeUser("gone", "BHT", { pin: "7391" });
    await db.user.update({ where: { id: u.id }, data: { active: false } });
    expect((await real.checkPin(u.id, "7391")).ok).toBe(false);
  });
});

describe("password sign-in", () => {
  it("counts wrong passwords toward the same lockout", async () => {
    await makeUser("dana", "NURSE");
    expect(await real.checkPassword("dana", "nope")).toMatchObject({ ok: false, error: expect.stringContaining("4 tries left") });
    expect((await real.checkPassword("DANA ", "pw123456")).ok).toBe(true);
  });
});
