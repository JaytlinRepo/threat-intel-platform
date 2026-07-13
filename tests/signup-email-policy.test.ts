import { describe, expect, it } from "vitest";
import {
  assertSignupEmailAllowed,
  isReputableMailDomain,
  isSignupEmailAllowed,
  isWorkSignupDomain,
  signupEmailPolicyError,
} from "@/lib/ide/signup-email-policy";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";

describe("signup email policy", () => {
  it("allows reputable consumer domains for password signup", () => {
    expect(isSignupEmailAllowed("ada@gmail.com", "password")).toBe(true);
    expect(isSignupEmailAllowed("ada@outlook.com", "password")).toBe(true);
    expect(isSignupEmailAllowed("ada@icloud.com", "password")).toBe(true);
    expect(isSignupEmailAllowed("ada@proton.me", "password")).toBe(true);
    expect(isReputableMailDomain("gmail.com")).toBe(true);
  });

  it("rejects burner and unknown custom domains for password signup", () => {
    expect(isSignupEmailAllowed("x@mailinator.com", "password")).toBe(false);
    expect(isSignupEmailAllowed("yibigek406@dysonc.com", "password")).toBe(false);
    expect(isSignupEmailAllowed("analyst@acmecorp.com", "password")).toBe(false);
    expect(signupEmailPolicyError("analyst@acmecorp.com", "password")).toMatch(/Google or Microsoft/i);
  });

  it("allows work custom domains via SSO, not disposable", () => {
    expect(isWorkSignupDomain("acmecorp.com")).toBe(true);
    expect(isSignupEmailAllowed("analyst@acmecorp.com", "sso")).toBe(true);
    expect(isSignupEmailAllowed("ada@gmail.com", "sso")).toBe(true);
    expect(isSignupEmailAllowed("x@mailinator.com", "sso")).toBe(false);
    expect(isDisposableEmail("x@yopmail.com")).toBe(true);
  });

  it("throws a clear error from assertSignupEmailAllowed", () => {
    expect(() => assertSignupEmailAllowed("burner@dysonc.com", "password")).toThrow(
      /reputable provider/i
    );
  });
});
