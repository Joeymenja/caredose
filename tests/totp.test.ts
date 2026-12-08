import { describe, it, expect } from "vitest";
import { base32Encode, totpCode, verifyTotp, sealSecret, openSecret, newTotpSecret } from "@/lib/totp";

describe("two-step sign-in codes", () => {
  // RFC 6238 appendix B test vector (SHA-1, key "12345678901234567890").
  const key = base32Encode(Buffer.from("12345678901234567890"));
  it("matches the published test vectors", () => {
    expect(totpCode(key, 59_000)).toBe("287082");
    expect(totpCode(key, 1111111109_000)).toBe("081804");
    expect(totpCode(key, 1234567890_000)).toBe("005924");
  });
  it("accepts one step of clock drift and rejects older codes", () => {
    const t = 1234567890_000;
    expect(verifyTotp(key, totpCode(key, t - 30_000), t)).toBe(true);
    expect(verifyTotp(key, totpCode(key, t - 90_000), t)).toBe(false);
    expect(verifyTotp(key, "abc123", t)).toBe(false);
  });
  it("stores the key encrypted", () => {
    const s = newTotpSecret();
    const sealed = sealSecret(s);
    expect(sealed).not.toContain(s);
    expect(openSecret(sealed)).toBe(s);
  });
});
