import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { isEmailDeliveryConfigured, isEmailDevLogMode } from "@/lib/email/config";

describe("isEmailDevLogMode", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_DEV_LOG_MODE;
    delete process.env.EMAIL_VERIFICATION_DEV_MODE;
    Object.defineProperty(process.env, "NODE_ENV", {
      value: "development",
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    process.env = env;
  });

  it("logs when Resend is not configured on dev", () => {
    process.env.EMAIL_VERIFICATION_DEV_MODE = "1";
    expect(isEmailDevLogMode()).toBe(true);
  });

  it("sends for real when Resend is configured even with EMAIL_VERIFICATION_DEV_MODE", () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_VERIFICATION_DEV_MODE = "1";
    expect(isEmailDeliveryConfigured()).toBe(true);
    expect(isEmailDevLogMode()).toBe(false);
  });

  it("forces log mode when EMAIL_DEV_LOG_MODE=1", () => {
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.EMAIL_DEV_LOG_MODE = "1";
    expect(isEmailDevLogMode()).toBe(true);
  });
});
