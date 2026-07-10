import { describe, expect, it, vi, beforeEach } from "vitest";
import * as opsAlerts from "@/lib/email/ops-alerts";
import {
  notifyLookupPaidPlanSelected,
  notifyLookupSignupVerified,
  shouldNotifyLookupPaidPlan,
} from "@/lib/ide/lookup-ops-alerts";

describe("shouldNotifyLookupPaidPlan", () => {
  it("alerts when moving onto Pro or Max", () => {
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "free", nextPlan: "pro" })).toBe(true);
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "pro", nextPlan: "max" })).toBe(true);
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "max", nextPlan: "pro" })).toBe(true);
  });

  it("skips free and no-op plan syncs", () => {
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "pro", nextPlan: "free" })).toBe(false);
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "pro", nextPlan: "pro" })).toBe(false);
    expect(shouldNotifyLookupPaidPlan({ previousPlan: "free", nextPlan: "free" })).toBe(false);
  });
});

describe("lookup ops alert senders", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("sends signup verified ops alert", async () => {
    const spy = vi.spyOn(opsAlerts, "sendOpsAlert").mockResolvedValue([{ status: "sent" }]);
    await notifyLookupSignupVerified({
      email: "analyst@example.com",
      fullName: "Ada Analyst",
      tenantId: "tenant_1",
      userId: "user_1",
      verifyChannel: "email",
      selectedPlan: "pro",
      checkoutStarted: true,
    });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "lookup_signup_verified",
        title: expect.stringContaining("analyst@example.com"),
        details: expect.objectContaining({
          selectedPlan: "pro",
          checkoutStarted: true,
        }),
      })
    );
  });

  it("sends paid plan ops alert for Pro/Max transitions", async () => {
    const spy = vi.spyOn(opsAlerts, "sendOpsAlert").mockResolvedValue([{ status: "sent" }]);
    await notifyLookupPaidPlanSelected({
      tenantId: "tenant_1",
      email: "analyst@example.com",
      previousPlan: "free",
      nextPlan: "max",
      billingStatus: "active",
      source: "stripe_checkout",
    });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "lookup_paid_plan",
        title: expect.stringContaining("Max"),
      })
    );
  });

  it("does not send paid plan alert for free", async () => {
    const spy = vi.spyOn(opsAlerts, "sendOpsAlert").mockResolvedValue([{ status: "sent" }]);
    await notifyLookupPaidPlanSelected({
      tenantId: "tenant_1",
      previousPlan: "pro",
      nextPlan: "free",
      billingStatus: "canceled",
      source: "stripe_subscription_deleted",
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
