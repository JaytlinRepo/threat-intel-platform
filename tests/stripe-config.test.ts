import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  isStripeConfigured,
  isStripeWebhooksConfigured,
  planForPriceId,
  priceIdForPlanInterval,
  requiresStripeCheckout,
  stripeMode,
  stripePublishableKey,
} from "@/lib/stripe/config";
import { stripeEnv } from "@/lib/stripe/env";
import {
  billingIntervalForPriceId,
  formatPlanPrice,
  formatPlanPriceOptions,
  normalizeBillingInterval,
} from "@/lib/stripe/pricing";

describe("stripe config", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.STRIPE_MODE;
    delete process.env.INTELLESCOPE_ENV;
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    delete process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    delete process.env.STRIPE_PRICE_ID_PRO;
    delete process.env.STRIPE_PRICE_ID_MAX;
    delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_PRO_ANNUAL;
    delete process.env.STRIPE_PRICE_ID_MAX_MONTHLY;
    delete process.env.STRIPE_PRICE_ID_MAX_ANNUAL;
    for (const suffix of ["TEST", "LIVE"] as const) {
      delete process.env[`STRIPE_SECRET_KEY_${suffix}`];
      delete process.env[`STRIPE_WEBHOOK_SECRET_${suffix}`];
      delete process.env[`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_${suffix}`];
      delete process.env[`STRIPE_PUBLISHABLE_KEY_${suffix}`];
      delete process.env[`STRIPE_PRICE_ID_PRO_MONTHLY_${suffix}`];
      delete process.env[`STRIPE_PRICE_ID_PRO_ANNUAL_${suffix}`];
      delete process.env[`STRIPE_PRICE_ID_MAX_MONTHLY_${suffix}`];
      delete process.env[`STRIPE_PRICE_ID_MAX_ANNUAL_${suffix}`];
    }
  });

  afterEach(() => {
    process.env = env;
  });

  it("is disabled without secret key and prices", () => {
    expect(isStripeConfigured()).toBe(false);
    expect(requiresStripeCheckout("pro")).toBe(false);
  });

  it("is enabled when key and monthly prices are set (annual optional)", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max_mo";
    expect(isStripeConfigured()).toBe(true);
    expect(requiresStripeCheckout("pro")).toBe(true);
    expect(requiresStripeCheckout("free")).toBe(false);
    expect(planForPriceId("price_pro_mo")).toBe("pro");
    expect(billingIntervalForPriceId("price_pro_mo")).toBe("monthly");
  });

  it("stays enabled for monthly-only even when annual prices are absent", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max_mo";
    expect(isStripeConfigured()).toBe(true);
    expect(requiresStripeCheckout("max")).toBe(true);
  });

  it("stays disabled when monthly prices are missing", () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_PRO_ANNUAL = "price_pro_yr";
    process.env.STRIPE_PRICE_ID_MAX_ANNUAL = "price_max_yr";
    expect(isStripeConfigured()).toBe(false);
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

  it("defaults stripe mode to live when only LIVE-suffixed secrets are present", () => {
    process.env.STRIPE_SECRET_KEY_LIVE = "sk_live_only";
    expect(stripeMode()).toBe("live");
  });

  it("defaults stripe mode to live when INTELLESCOPE_ENV=production", () => {
    process.env.INTELLESCOPE_ENV = "production";
    expect(stripeMode()).toBe("live");
  });

  it("STRIPE_MODE overrides INTELLESCOPE_ENV", () => {
    process.env.INTELLESCOPE_ENV = "production";
    process.env.STRIPE_MODE = "test";
    expect(stripeMode()).toBe("test");
  });

  it("prefers mode-suffixed vars over unsuffixed", () => {
    process.env.STRIPE_MODE = "test";
    process.env.STRIPE_SECRET_KEY = "sk_unsuffixed";
    process.env.STRIPE_SECRET_KEY_TEST = "sk_test_mode";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_unsuffixed_pro";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY_TEST = "price_test_pro";
    process.env.STRIPE_PRICE_ID_PRO_ANNUAL_TEST = "price_test_pro_yr";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY_TEST = "price_test_max";
    process.env.STRIPE_PRICE_ID_MAX_ANNUAL_TEST = "price_test_max_yr";
    expect(stripeEnv("STRIPE_SECRET_KEY")).toBe("sk_test_mode");
    expect(priceIdForPlanInterval("pro", "monthly")).toBe("price_test_pro");
    expect(isStripeConfigured()).toBe(true);
  });

  it("STRIPE_MODE=live selects the live credential set", () => {
    process.env.STRIPE_MODE = "live";
    process.env.STRIPE_SECRET_KEY_TEST = "sk_test_x";
    process.env.STRIPE_SECRET_KEY_LIVE = "sk_live_x";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY_TEST = "price_test_pro";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY_TEST = "price_test_max";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY_LIVE = "price_live_pro";
    process.env.STRIPE_PRICE_ID_PRO_ANNUAL_LIVE = "price_live_pro_yr";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY_LIVE = "price_live_max";
    process.env.STRIPE_PRICE_ID_MAX_ANNUAL_LIVE = "price_live_max_yr";
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY_LIVE = "pk_live_x";
    process.env.STRIPE_WEBHOOK_SECRET_LIVE = "whsec_live";
    expect(stripeEnv("STRIPE_SECRET_KEY")).toBe("sk_live_x");
    expect(priceIdForPlanInterval("pro", "monthly")).toBe("price_live_pro");
    expect(stripePublishableKey()).toBe("pk_live_x");
    expect(isStripeWebhooksConfigured()).toBe(true);
    expect(isStripeConfigured()).toBe(true);
  });

  it("falls back to unsuffixed when mode-suffixed vars are absent", () => {
    process.env.STRIPE_MODE = "live";
    process.env.STRIPE_SECRET_KEY = "sk_live_fallback";
    process.env.STRIPE_PRICE_ID_PRO_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_PRO_ANNUAL = "price_pro_yr";
    process.env.STRIPE_PRICE_ID_MAX_MONTHLY = "price_max_mo";
    process.env.STRIPE_PRICE_ID_MAX_ANNUAL = "price_max_yr";
    expect(stripeEnv("STRIPE_SECRET_KEY")).toBe("sk_live_fallback");
    expect(isStripeConfigured()).toBe(true);
  });
});

describe("stripe pricing display", () => {
  it("formats monthly and annual prices", () => {
    expect(formatPlanPrice("pro", "monthly")).toBe("$49 / mo");
    expect(formatPlanPrice("pro", "annual")).toBe("$499 / yr");
    expect(formatPlanPrice("max", "monthly")).toBe("$100 / mo");
    expect(formatPlanPrice("max", "annual")).toBe("$1000 / yr");
  });

  it("formats both interval options on one line", () => {
    expect(formatPlanPriceOptions("pro")).toBe("$49 / mo · $499 / yr");
    expect(formatPlanPriceOptions("max")).toBe("$100 / mo · $1000 / yr");
    expect(formatPlanPriceOptions("free")).toBe("Free");
  });

  it("defaults invalid billing interval to monthly", () => {
    expect(normalizeBillingInterval(undefined)).toBe("monthly");
    expect(normalizeBillingInterval("annual")).toBe("annual");
  });
});
