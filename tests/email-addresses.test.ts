import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  brandSupportEmail,
  notificationsFromAddress,
  platformOperatorEmails,
  transactionalFromAddress,
} from "@/lib/email/addresses";
import { fromAddressForPurpose } from "@/lib/email/config";

describe("email addresses", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    process.env.NEXT_PUBLIC_BRAND_DOMAIN = "intellescope.io";
    process.env.NEXT_PUBLIC_BRAND_NAME = "Intellescope";
  });

  afterEach(() => {
    process.env = env;
  });

  it("defaults support and transactional from addresses", () => {
    expect(brandSupportEmail()).toBe("support@intellescope.io");
    expect(transactionalFromAddress()).toContain("noreply@intellescope.io");
    expect(notificationsFromAddress()).toContain("notifications@intellescope.io");
  });

  it("respects env overrides", () => {
    process.env.BRAND_SUPPORT_EMAIL = "help@example.com";
    process.env.EMAIL_FROM = "App <noreply@example.com>";
    expect(brandSupportEmail()).toBe("help@example.com");
    expect(transactionalFromAddress()).toBe("App <noreply@example.com>");
  });

  it("parses platform operator emails", () => {
    process.env.PLATFORM_OPERATOR_EMAILS = "ops@example.com, alerts@example.com";
    expect(platformOperatorEmails()).toEqual(["ops@example.com", "alerts@example.com"]);
  });

  it("maps purpose to from addresses", () => {
    expect(fromAddressForPurpose("transactional")).toContain("noreply@");
    expect(fromAddressForPurpose("notification")).toContain("notifications@");
    expect(fromAddressForPurpose("ops_alert")).toContain("alerts@");
  });
});
