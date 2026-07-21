import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  ENTERPRISE_OVERAGE_USD,
  ENTERPRISE_SEAT_PRICING_USD,
  enterpriseIncludedUnits,
  enterpriseOverageUnits,
  enterpriseSeatListTotalUsd,
  enterpriseUsageIsSoftCapped,
  formatEnterpriseSeatPriceOptions,
  isEnterpriseStripeCatalogConfigured,
  overageKindForUsage,
} from "@/lib/stripe/enterprise-pricing";

describe("enterprise pricing catalog", () => {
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

  it("uses enterprise Pro/Max amounts per seat", () => {
    expect(ENTERPRISE_SEAT_PRICING_USD.pro).toEqual({ monthly: 30, annual: 150 });
    expect(ENTERPRISE_SEAT_PRICING_USD.max).toEqual({ monthly: 100, annual: 1000 });
    expect(formatEnterpriseSeatPriceOptions("pro")).toBe(
      "$30 per seat / mo · $150 per seat / yr"
    );
    expect(formatEnterpriseSeatPriceOptions("max")).toBe(
      "$100 per seat / mo · $1000 per seat / yr"
    );
    expect(enterpriseSeatListTotalUsd("pro", 10, "annual")).toBe(1500);
  });

  it("defines overage unit rates for soft excess", () => {
    expect(ENTERPRISE_OVERAGE_USD.shared_usage).toBe(0.2);
    expect(ENTERPRISE_OVERAGE_USD.report).toBe(0.5);
    expect(ENTERPRISE_OVERAGE_USD.manual_refresh).toBe(0.25);
    expect(overageKindForUsage("lookup")).toBe("shared_usage");
    expect(overageKindForUsage("agent_message")).toBe("shared_usage");
    expect(overageKindForUsage("brief")).toBe("brief");
  });

  it("scales included allotments by seat count × tier quota", () => {
    // Pro lookups = 30/day per seat
    expect(enterpriseIncludedUnits("pro", 5, "lookup")).toBe(150);
    expect(enterpriseIncludedUnits("max", 2, "lookup")).toBe(200);
    expect(enterpriseOverageUnits(150, 160)).toBe(10);
    expect(enterpriseOverageUnits(150, 140)).toBe(0);
  });

  it("soft-caps enterprise and hard-caps Lookup freemium", () => {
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
