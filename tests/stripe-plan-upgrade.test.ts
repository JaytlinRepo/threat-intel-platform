import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { changeIdeTenantPlan } from "@/lib/ide/plan-upgrade-service";

describe("changeIdeTenantPlan with Stripe", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max";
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
});
