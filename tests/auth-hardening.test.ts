import { describe, expect, it, beforeEach } from "vitest";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  resetLoginRateLimitsForTests,
} from "@/lib/auth/login-rate-limit";
import {
  isSafeRelativeCallbackPath,
  sanitizeAppCallbackUrl,
} from "@/lib/auth/safe-callback-url";
import { resolvePostLoginPath, isLookupCallbackUrl } from "@/lib/lookup-product";
import { isDemoSeedUserId } from "@/lib/auth/resolve-demo-user";

describe("safe callback URLs", () => {
  it("rejects open-redirect patterns", () => {
    expect(isSafeRelativeCallbackPath("/home")).toBe(true);
    expect(isSafeRelativeCallbackPath("/lookup/account")).toBe(true);
    expect(isSafeRelativeCallbackPath("//evil.example/phish")).toBe(false);
    expect(isSafeRelativeCallbackPath("https://evil.example/")).toBe(false);
    expect(isSafeRelativeCallbackPath("/\\evil")).toBe(false);
    expect(isSafeRelativeCallbackPath("lookup")).toBe(false);
  });

  it("falls back when sanitizing unsafe callbacks", () => {
    expect(sanitizeAppCallbackUrl("//evil.example", "/home")).toBe("/home");
    expect(sanitizeAppCallbackUrl("/dashboards", "/home")).toBe("/dashboards");
  });

  it("blocks absolute lookup lookalikes in isLookupCallbackUrl", () => {
    expect(isLookupCallbackUrl("https://evil.example/lookup")).toBe(false);
    expect(isLookupCallbackUrl("/lookup")).toBe(true);
  });

  it("keeps enterprise post-login on-app only", () => {
    const previous = process.env.ENTERPRISE_APP_ENABLED;
    process.env.ENTERPRISE_APP_ENABLED = "1";
    try {
      expect(resolvePostLoginPath("//evil.example", "enterprise")).toBe("/home");
      expect(resolvePostLoginPath("https://evil.example/home", "enterprise")).toBe("/home");
      expect(resolvePostLoginPath("/dashboards", "enterprise")).toBe("/dashboards");
      expect(resolvePostLoginPath("/lookup/account", "enterprise")).toBe("/home");
    } finally {
      if (previous === undefined) delete process.env.ENTERPRISE_APP_ENABLED;
      else process.env.ENTERPRISE_APP_ENABLED = previous;
    }
  });
});

describe("demo seed allowlist", () => {
  it("rejects arbitrary user ids", () => {
    expect(isDemoSeedUserId("u_jaytaskew_dev_admin")).toBe(false);
    expect(isDemoSeedUserId("u_priya")).toBe(true);
  });
});

describe("login rate limit", () => {
  beforeEach(() => {
    resetLoginRateLimitsForTests();
  });

  it("blocks after too many attempts for one email", () => {
    for (let i = 0; i < 10; i += 1) {
      expect(checkLoginRateLimit({ email: "victim@example.com" })).toBe(true);
    }
    expect(checkLoginRateLimit({ email: "victim@example.com" })).toBe(false);
    clearLoginRateLimit("victim@example.com");
    expect(checkLoginRateLimit({ email: "victim@example.com" })).toBe(true);
  });

  it("blocks after too many attempts from one IP", () => {
    for (let i = 0; i < 40; i += 1) {
      expect(checkLoginRateLimit({ ip: "203.0.113.9" })).toBe(true);
    }
    expect(checkLoginRateLimit({ ip: "203.0.113.9" })).toBe(false);
  });
});
