import { describe, expect, it, vi, beforeEach } from "vitest";
import * as emailClient from "@/lib/email/client";
import {
  notifyLookupPaidPlanSelected,
  notifyLookupSignupVerified,
  shouldNotifyLookupPaidPlan,
} from "@/lib/ide/lookup-ops-alerts";
import {
  lookupPlanUpgradeOpsTemplate,
  lookupSignupUnlockedOpsTemplate,
} from "@/lib/email/templates/lookup-ops-lifecycle";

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

describe("lookup lifecycle ops templates", () => {
  it("renders a celebratory signup email with tier, not JSON", () => {
    const { subject, html } = lookupSignupUnlockedOpsTemplate({
      fullName: "Ada Analyst",
      email: "analyst@example.com",
      plan: "pro",
      verifyChannel: "email",
      checkoutStarted: true,
    });
    expect(subject).toContain("analyst@example.com");
    expect(subject).toContain("Analyst");
    expect(html).toContain("They’re in");
    expect(html).toContain("Analyst");
    expect(html).not.toContain("JSON.stringify");
    expect(html).not.toMatch(/"tenantId"/);
  });

  it("renders an upgrade email with from → to tier", () => {
    const { subject, html } = lookupPlanUpgradeOpsTemplate({
      email: "analyst@example.com",
      tenantId: "tenant_1",
      previousPlan: "free",
      nextPlan: "max",
      billingStatus: "active",
      source: "stripe_checkout",
    });
    expect(subject).toContain("Max");
    expect(html).toContain("Plan upgraded");
    expect(html).toContain("Max");
    expect(html).toContain("Free");
    expect(html).not.toMatch(/\{\s*"tenantId"/);
  });
});

describe("lookup ops alert senders", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.PLATFORM_OPERATOR_EMAILS = "ops@intellescope.io";
  });

  it("sends signup verified ops email with HTML body", async () => {
    const spy = vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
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
        purpose: "ops_alert",
        to: ["ops@intellescope.io"],
        subject: expect.stringContaining("analyst@example.com"),
        html: expect.stringContaining("They’re in"),
      })
    );
  });

  it("sends paid plan ops email for Pro/Max transitions", async () => {
    const spy = vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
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
        subject: expect.stringContaining("Max"),
        html: expect.stringContaining("Plan upgraded"),
      })
    );
  });

  it("does not send paid plan alert for free", async () => {
    const spy = vi.spyOn(emailClient, "sendEmail").mockResolvedValue([{ status: "sent" }]);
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
