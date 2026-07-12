import { describe, expect, it } from "vitest";
import { googleAuthConfigured } from "@/lib/auth/google-configured";
import { loginErrorMessage } from "@/lib/auth/login-errors";
import {
  buildLookupOauthSignupIntent,
} from "@/lib/auth/lookup-oauth-signup-intent";

describe("googleAuthConfigured", () => {
  it("is false without credentials", () => {
    const prevId = process.env.GOOGLE_CLIENT_ID;
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    expect(googleAuthConfigured()).toBe(false);
    process.env.GOOGLE_CLIENT_ID = prevId;
    process.env.GOOGLE_CLIENT_SECRET = prevSecret;
  });
});

describe("lookup oauth signup intent", () => {
  it("normalizes plan and billing interval", () => {
    const intent = buildLookupOauthSignupIntent({
      plan: "pro",
      billingInterval: "annual",
    });
    expect(intent.plan).toBe("pro");
    expect(intent.billingInterval).toBe("annual");
    expect(intent.acceptedTerms).toBe(true);
    expect(intent.exp).toBeGreaterThan(Date.now());
  });
});

describe("login errors for Google", () => {
  it("explains NeedSignup and enterprise denial", () => {
    expect(loginErrorMessage("NeedSignup")).toMatch(/sign up/i);
    expect(loginErrorMessage("GoogleEnterpriseDenied")).toMatch(/enterprise/i);
    expect(loginErrorMessage("MicrosoftEnterpriseDenied")).toMatch(/enterprise/i);
  });
});

describe("microsoftAuthConfigured", () => {
  it("is false without credentials", async () => {
    const { microsoftAuthConfigured } = await import("@/lib/auth/microsoft-configured");
    const prevId = process.env.MICROSOFT_CLIENT_ID;
    const prevSecret = process.env.MICROSOFT_CLIENT_SECRET;
    delete process.env.MICROSOFT_CLIENT_ID;
    delete process.env.MICROSOFT_CLIENT_SECRET;
    expect(microsoftAuthConfigured()).toBe(false);
    process.env.MICROSOFT_CLIENT_ID = prevId;
    process.env.MICROSOFT_CLIENT_SECRET = prevSecret;
  });
});

describe("verifyGoogleIdToken", () => {
  it("rejects garbage tokens", async () => {
    const { verifyGoogleIdToken } = await import("@/lib/auth/verify-google-id-token");
    expect(await verifyGoogleIdToken("not.a.jwt")).toBeNull();
  });
});
