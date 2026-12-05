import { describe, expect, it } from "vitest";
import {
  decodeBase32,
  encodeBase32,
  totpCode,
  totpOtpauthUrl,
  verifyTotpCode,
} from "@/lib/auth/totp";

describe("totp", () => {
  it("round-trips base32 secrets", () => {
    const bytes = Buffer.from("12345678901234567890", "utf8");
    expect(decodeBase32(encodeBase32(bytes)).equals(bytes)).toBe(true);
  });

  it("accepts the current code and rejects a wrong code", () => {
    const secret = Buffer.from("12345678901234567890", "utf8");
    const at = 1_700_000_000_000;
    const code = totpCode(secret, at);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, at).ok).toBe(true);
    expect(verifyTotpCode(secret, "000000", at).ok).toBe(false);
  });

  it("rejects a code already used in this time step", () => {
    const secret = Buffer.from("12345678901234567890", "utf8");
    const at = 1_700_000_030_000;
    const verified = verifyTotpCode(secret, totpCode(secret, at), at);
    expect(verified.ok).toBe(true);
    expect(verifyTotpCode(secret, totpCode(secret, at), at, verified.step).ok).toBe(false);
  });

  it("builds an otpauth URL for the brand issuer", () => {
    const url = totpOtpauthUrl({
      email: "lookup-reset@example.com",
      secretBase32: "JBSWY3DPEHPK3PXP",
    });
    expect(url.startsWith("otpauth://totp/")).toBe(true);
    expect(url).toContain("lookup-reset%40example.com");
    expect(url).toContain("secret=JBSWY3DPEHPK3PXP");
  });
});
