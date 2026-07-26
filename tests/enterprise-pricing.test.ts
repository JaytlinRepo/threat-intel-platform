import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  ENTERPRISE_OVERAGE_USD,
  PLATFORM_LIST_PRICING_USD,
  PLATFORM_LOOKUPS_MONTHLY,
  PLATFORM_TIER_LABEL,
  enterpriseIncludedUnits,
  enterpriseOverageUnits,
  enterpriseSeatListTotalUsd,
  enterpriseUsageIsSoftCapped,
  formatEnterpriseSeatPriceOptions,
  isEnterpriseStripeCatalogConfigured,
  overageKindForUsage,
  platformSharedOverageUsd,
} from "@/lib/stripe/enterprise-pricing";

describe("Platform pricing catalog", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.STRIPE_SECRET_KEY;
    for (const suffix of ["", "_TEST", "_LIVE"] as const) {
      for (const key of [
        "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY",
        "STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL",
        "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY",
        "STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL",
        "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED",
        "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF",
        "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT",
        "STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH",
      ]) {
        delete process.env[`${key}${suffix}`];
      }
    }
  });

  afterEach(() => {
    process.env = env;
  });

  it("uses Platform / Platform Scale annual list prices (not seats)", () => {
    expect(PLATFORM_TIER_LABEL.pro).toBe("Platform");
    expect(PLATFORM_TIER_LABEL.max).toBe("Platform Scale");
    expect(PLATFORM_LIST_PRICING_USD.pro).toEqual({ monthly: 5_000, annual: 60_000 });
    expect(PLATFORM_LIST_PRICING_USD.max).toEqual({ monthly: 10_000, annual: 120_000 });
    expect(formatEnterpriseSeatPriceOptions("pro")).toBe("$5,000 / mo · $60,000 / yr");
    expect(formatEnterpriseSeatPriceOptions("max")).toBe("$10,000 / mo · $120,000 / yr");
    expect(enterpriseSeatListTotalUsd("pro", 10, "annual")).toBe(60_000);
  });

  it("pools monthly lookups and tiers shared overage", () => {
    expect(PLATFORM_LOOKUPS_MONTHLY.pro).toBe(25_000);
    expect(PLATFORM_LOOKUPS_MONTHLY.max).toBe(100_000);
    expect(platformSharedOverageUsd("pro")).toBe(0.2);
    expect(platformSharedOverageUsd("max")).toBe(0.15);
    expect(ENTERPRISE_OVERAGE_USD.shared_usage).toBe(0.2);
    expect(overageKindForUsage("lookup")).toBe("shared_usage");
    expect(overageKindForUsage("agent_message")).toBe("shared_usage");
    expect(overageKindForUsage("brief")).toBe("brief");
  });

  it("includes monthly lookup pools independent of seat count", () => {
    expect(enterpriseIncludedUnits("pro", 5, "lookup")).toBe(25_000);
    expect(enterpriseIncludedUnits("max", 2, "lookup")).toBe(100_000);
    expect(enterpriseOverageUnits(25_000, 25_010)).toBe(10);
    expect(enterpriseOverageUnits(25_000, 24_000)).toBe(0);
  });

  it("soft-caps Platform and hard-caps Lookup freemium", () => {
    expect(enterpriseUsageIsSoftCapped("enterprise")).toBe(true);
    expect(enterpriseUsageIsSoftCapped("analyst_ide")).toBe(false);
  });

  it("requires seat + overage price IDs to be configured", () => {
    expect(isEnterpriseStripeCatalogConfigured()).toBe(false);
    process.env.STRIPE_SECRET_KEY = "sk_test_x";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL = "price_pro_yr";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY = "price_max_mo";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL = "price_max_yr";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED = "price_ov_shared";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF = "price_ov_brief";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT = "price_ov_report";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH = "price_ov_refresh";
    expect(isEnterpriseStripeCatalogConfigured()).toBe(true);
  });
});
