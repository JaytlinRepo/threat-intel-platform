import { describe, expect, it } from "vitest";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";

describe("pending signup contract", () => {
  it("account is verified when provision marks email or phone", () => {
    expect(isLookupAccountVerified({ emailVerifiedAt: new Date(), phoneVerifiedAt: null })).toBe(
      true
    );
    expect(isLookupAccountVerified({ emailVerifiedAt: null, phoneVerifiedAt: new Date() })).toBe(
      true
    );
  });
});
