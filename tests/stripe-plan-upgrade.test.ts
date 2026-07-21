import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { changeIdeTenantPlan } from "@/lib/ide/plan-upgrade-service";

describe("changeIdeTenantPlan with Stripe", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    process.env.STRIPE_MODE = "test";
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_PRO_ANNUAL = "price_pro_yr";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max_mo";
    process.env.STRIPE_PRICE_ID_MAX_ANNUAL = "price_max_yr";
    delete process.env.STRIPE_SECRET_KEY_TEST;
    delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY_TEST;
    delete process.env.STRIPE_PRICE_ID_PRO_ANNUAL_TEST;
    delete process.env.STRIPE_PRICE_ID_MAX_MONTHLY_TEST;
    delete process.env.STRIPE_PRICE_ID_MAX_ANNUAL_TEST;
    delete process.env.ALLOW_SELF_SERVE_PAID_PLANS;
  });

  afterEach(() => {
    process.env = env;
  });

  it("blocks self-serve upgrades to paid tiers when Stripe is configured", async () => {
    await expect(
      changeIdeTenantPlan({
        tenantId: "tenant_1",
        userId: "user_1",
        currentPlan: "free",
        targetPlan: "pro",
      })
    ).rejects.toThrow(/Stripe checkout/i);
  });

  it("blocks self-serve downgrades when Stripe is configured", async () => {
    await expect(
      changeIdeTenantPlan({
        tenantId: "tenant_1",
        userId: "user_1",
        currentPlan: "max",
        targetPlan: "pro",
      })
    ).rejects.toThrow(/billing portal/i);

    await expect(
      changeIdeTenantPlan({
        tenantId: "tenant_1",
        userId: "user_1",
        currentPlan: "pro",
        targetPlan: "free",
      })
    ).rejects.toThrow(/billing portal/i);
  });

  it("blocks self-serve upgrades when Stripe is not configured (fail-closed)", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_MAX_MONTHLY;
    await expect(
      changeIdeTenantPlan({
        tenantId: "tenant_1",
        userId: "user_1",
        currentPlan: "free",
        targetPlan: "max",
      })
    ).rejects.toThrow(/Stripe billing/i);
  });

  it("escape hatch skips the Stripe gate (still may fail on DB)", async () => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_MAX_MONTHLY;
    process.env.ALLOW_SELF_SERVE_PAID_PLANS = "1";
    let message = "";
    try {
      await changeIdeTenantPlan({
        tenantId: "tenant_1",
        userId: "user_1",
        currentPlan: "free",
        targetPlan: "pro",
        source: "self_serve",
      });
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    expect(message).not.toMatch(/Stripe/i);
  });
});
