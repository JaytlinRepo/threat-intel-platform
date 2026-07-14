import { describe, expect, it } from "vitest";
import {
  mergeEnterpriseBillingFeatures,
  overageUnitsFromIncrement,
  parseEnterpriseBillingFeatures,
} from "@/lib/ops/enterprise-billing-features";

describe("enterprise billing features", () => {
  it("parses seat catalog from tenant features", () => {
    expect(
      parseEnterpriseBillingFeatures({
        consortiumHub: false,
        enterpriseBilling: { tier: "max", seats: 12, stripeCustomerId: "cus_x" },
      })
    ).toEqual({ tier: "max", seats: 12, stripeCustomerId: "cus_x" });
    expect(parseEnterpriseBillingFeatures({ consortiumHub: true })).toBeNull();
  });

  it("merges billing without dropping other feature flags", () => {
    const merged = mergeEnterpriseBillingFeatures(
      { consortiumHub: true },
      { tier: "pro", seats: 5 }
    );
    expect(merged.consortiumHub).toBe(true);
    expect(merged.enterpriseBilling).toEqual({ tier: "pro", seats: 5 });
  });

  it("bills only the overage portion of an increment", () => {
    expect(overageUnitsFromIncrement(100, 95, 10)).toBe(5);
    expect(overageUnitsFromIncrement(100, 80, 10)).toBe(0);
    expect(overageUnitsFromIncrement(100, 100, 3)).toBe(3);
    expect(overageUnitsFromIncrement(Number.POSITIVE_INFINITY, 1000, 50)).toBe(0);
  });
});
