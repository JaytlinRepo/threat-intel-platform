import { describe, expect, it } from "vitest";
import { tenantEmailNotificationsEnabled } from "@/lib/email/notifications";

describe("tenantEmailNotificationsEnabled", () => {
  it("defaults to enabled", () => {
    expect(tenantEmailNotificationsEnabled({})).toBe(true);
    expect(tenantEmailNotificationsEnabled(null)).toBe(true);
  });

  it("respects tenant feature flag", () => {
    expect(tenantEmailNotificationsEnabled({ emailNotifications: false })).toBe(false);
    expect(tenantEmailNotificationsEnabled({ emailNotifications: true })).toBe(true);
  });
});
