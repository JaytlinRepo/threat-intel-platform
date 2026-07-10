import { describe, expect, it } from "vitest";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";

describe("isLookupAccountVerified", () => {
  it("is true when email is verified", () => {
    expect(
      isLookupAccountVerified({ emailVerifiedAt: new Date("2026-01-01"), phoneVerifiedAt: null })
    ).toBe(true);
  });

  it("is true when phone is verified", () => {
    expect(
      isLookupAccountVerified({ emailVerifiedAt: null, phoneVerifiedAt: new Date("2026-01-01") })
    ).toBe(true);
  });

  it("is false when neither channel is verified", () => {
    expect(isLookupAccountVerified({ emailVerifiedAt: null, phoneVerifiedAt: null })).toBe(false);
  });
});
