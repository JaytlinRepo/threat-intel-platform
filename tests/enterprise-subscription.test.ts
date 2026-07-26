import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { buildEnterpriseSubscriptionItems } from "@/lib/stripe/enterprise-subscription";

describe("Platform subscription items", () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    process.env.STRIPE_MODE = "test";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_ANNUAL = "price_pro_yr";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_PRO_SEAT_MONTHLY = "price_pro_mo";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_ANNUAL = "price_max_yr";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_MAX_SEAT_MONTHLY = "price_max_mo";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_SHARED = "price_ov_shared";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_BRIEF = "price_ov_brief";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_REPORT = "price_ov_report";
    process.env.STRIPE_PRICE_ID_ENTERPRISE_OVERAGE_MANUAL_REFRESH = "price_ov_refresh";
  });

  afterEach(() => {
    process.env = env;
  });

  it("builds one Platform SKU plus four metered overage items (seats ignored)", () => {
    const items = buildEnterpriseSubscriptionItems({
      tier: "pro",
      seats: 8,
      billingInterval: "annual",
    });
    expect(items).toEqual([
      { price: "price_pro_yr", quantity: 1 },
      { price: "price_ov_shared" },
      { price: "price_ov_brief" },
      { price: "price_ov_report" },
      { price: "price_ov_refresh" },
    ]);
  });

  it("uses monthly list price when interval is monthly", () => {
    const items = buildEnterpriseSubscriptionItems({
      tier: "max",
      seats: 2,
      billingInterval: "monthly",
    });
    expect(items[0]).toEqual({ price: "price_max_mo", quantity: 1 });
    expect(items).toHaveLength(5);
  });
});
