import { describe, expect, it } from "vitest";
import { isLookupAccountVerified } from "@/lib/auth/account-verification";
import {
  generateVerificationToken,
  hashVerificationToken,
} from "@/lib/ide/usage";

describe("pending signup contract", () => {
  it("account is verified when provision marks email or phone", () => {
    expect(isLookupAccountVerified({ emailVerifiedAt: new Date(), phoneVerifiedAt: null })).toBe(
      true
    );
    expect(isLookupAccountVerified({ emailVerifiedAt: null, phoneVerifiedAt: new Date() })).toBe(
      true
    );
  });

  it("post-verify login tokens are hashed one-way (never store plaintext)", () => {
    const token = generateVerificationToken();
    const hash = hashVerificationToken(token);
    expect(hash).toHaveLength(64);
    expect(hash).not.toBe(token);
    expect(hashVerificationToken(token)).toBe(hash);
    expect(hashVerificationToken(`${token}x`)).not.toBe(hash);
  });
});
