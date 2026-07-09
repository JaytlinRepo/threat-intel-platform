import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  isStripeConfigured,
  isStripeWebhooksConfigured,
  planForPriceId,
  priceIdForPlanInterval,
  requiresStripeCheckout,
} from "@/lib/stripe/config";
import {
  billingIntervalForPriceId,
  formatPlanPrice,
  normalizeBillingInterval,
} from "@/lib/stripe/pricing";

describe("stripe config", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.STRIPE_PRICE_ID_PRO;
    delete process.env.STRIPE_PRICE_ID_MAX;
    delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_PRO_ANNUAL;
    delete process.env.STRIPE_PRICE_ID_MAX_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_MAX_ANNUAL;
  });

  afterEach(() => {
    process.env = env;
  });

  it("is disabled without secret key and prices", () => {
    expect(isStripeConfigured()).toBe(false);
    expect(requiresStripeCheckout("pro")).toBe(false);
  });

  it("is enabled when key and monthly prices are set", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max_mo";
    expect(isStripeConfigured()).toBe(true);
    expect(requiresStripeCheckout("pro")).toBe(true);
    expect(requiresStripeCheckout("free")).toBe(false);
    expect(planForPriceId("price_pro_mo")).toBe("pro");
    expect(billingIntervalForPriceId("price_pro_mo")).toBe("monthly");
  });

  it("falls back to legacy monthly price env vars", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO = "price_pro_legacy";
    process.env.STRIPE_PRICE_ID_MAX = "price_max_legacy";
    expect(priceIdForPlanInterval("pro", "monthly")).toBe("price_pro_legacy");
    expect(planForPriceId("price_pro_legacy")).toBe("pro");
  });

  it("tracks webhook secret separately", () => {
    expect(isStripeWebhooksConfigured()).toBe(false);
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
    expect(isStripeWebhooksConfigured()).toBe(true);
    expect(priceIdForPlanInterval("free", "monthly")).toBeNull();
  });
});

describe("stripe pricing display", () => {
  it("formats monthly and annual prices", () => {
    expect(formatPlanPrice("pro", "monthly")).toBe("$20/mo");
    expect(formatPlanPrice("pro", "annual")).toBe("$100/yr");
    expect(formatPlanPrice("max", "monthly")).toBe("$100/mo");
    expect(formatPlanPrice("max", "annual")).toBe("$1000/yr");
  });

  it("defaults invalid billing interval to monthly", () => {
    expect(normalizeBillingInterval(undefined)).toBe("monthly");
    expect(normalizeBillingInterval("annual")).toBe("annual");
  });
});
