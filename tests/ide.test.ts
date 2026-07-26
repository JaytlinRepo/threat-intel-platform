import { describe, expect, it } from "vitest";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  dailyAllowanceFromMonthly,
  isKindUsageExhausted,
  isSharedUsageExhausted,
  monthlyQuotaExceeded,
  quotaExceeded,
  quotaRemaining,
  startOfUtcDay,
  usageLimitForPlan,
  usagePeriodStartForPlan,
  usageResetCadence,
  utcDaysInMonth,
} from "@/lib/ide/usage-math";
import { IDE_PLAN_LIMITS, IDE_PLANS_FOR_SALE } from "@/lib/ide/plans";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";
import { inferMitreTechniquesFromEnrichment, inferTechniqueIdsFromEnrichment } from "@/lib/ide/mitre-infer";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("IDE plan quotas", () => {
  it("gates bulk to Analyst (and grandfathered Max); Free has no bulk", () => {
    expect(IDE_PLAN_LIMITS.free.bulkLookup).toBe(false);
    expect(IDE_PLAN_LIMITS.pro.bulkLookup).toBe(true);
    expect(IDE_PLAN_LIMITS.max.bulkLookup).toBe(true);
  });

  it("gates API & MCP access to Analyst and Max only", () => {
    expect(IDE_PLAN_LIMITS.free.apiAccess).toBe(false);
    expect(IDE_PLAN_LIMITS.pro.apiAccess).toBe(true);
    expect(IDE_PLAN_LIMITS.max.apiAccess).toBe(true);
  });

  it("retires Max from sale while keeping the plan id for grandfathering", () => {
    expect(IDE_PLANS_FOR_SALE).toEqual(["free", "pro"]);
  });

  it("enforces Free daily ceiling of 10", () => {
    const dailyLimit = IDE_PLAN_LIMITS.free.lookupsDailyMax;
    expect(dailyLimit).toBe(10);
    expect(quotaExceeded("free", "lookup", dailyLimit)).toBe(true);
    expect(quotaExceeded("free", "lookup", dailyLimit - 1, 1)).toBe(false);
    expect(quotaRemaining("max", "brief", 100)).toBe(Number.POSITIVE_INFINITY);
  });

  it("shares lookups, bulk rows, and agent turns on one Usage pool", () => {
    const dailyLookups = IDE_PLAN_LIMITS.free.lookupsDailyMax;
    expect(
      quotaExceeded("free", "lookup", { lookup: dailyLookups - 1, bulk_row: 0 }, 1)
    ).toBe(false);
    expect(
      quotaExceeded("free", "lookup", { lookup: 4, bulk_row: 6 }, 1)
    ).toBe(true);
    expect(
      quotaExceeded("free", "lookup", { lookup: 9, agent_message: 1, bulk_row: 0 }, 1)
    ).toBe(true);
    expect(
      quotaExceeded("free", "agent_message", { lookup: 9, agent_message: 0, bulk_row: 0 }, 1)
    ).toBe(false);
    expect(
      quotaExceeded("free", "agent_message", { lookup: 9, agent_message: 1, bulk_row: 0 }, 1)
    ).toBe(true);
    expect(quotaRemaining("free", "agent_message", { lookup: 3, agent_message: 2 })).toBe(5);
  });

  it("exposes exhaustion helpers for UI gating", () => {
    const start = startOfUtcDay();
    const exhausted = buildUsageSummary({
      plan: "free",
      periodStart: start,
      used: { lookup: 8, agent_message: 2, bulk_row: 0, manual_refresh: 0, report: 3 },
      monthlyUsed: { lookup: 40, agent_message: 0, bulk_row: 0 },
    });
    expect(isSharedUsageExhausted(exhausted)).toBe(true);
    expect(isKindUsageExhausted(exhausted, "report")).toBe(true);
    expect(isKindUsageExhausted(exhausted, "manual_refresh")).toBe(true);

    const open = buildUsageSummary({
      plan: "pro",
      periodStart: currentUsagePeriodStart(),
      used: { lookup: 1, agent_message: 0, report: 1, manual_refresh: 1 },
      dailyUsed: { lookup: 1 },
    });
    expect(isSharedUsageExhausted(open)).toBe(false);
    expect(isKindUsageExhausted(open, "report")).toBe(false);
    expect(isKindUsageExhausted(open, "manual_refresh")).toBe(false);
  });

  it("limits manual refresh separately from lookups", () => {
    expect(IDE_PLAN_LIMITS.free.manualRefreshes).toBe(0);
    expect(IDE_PLAN_LIMITS.pro.manualRefreshes).toBe(20);
    expect(IDE_PLAN_LIMITS.max.manualRefreshes).toBe(40);
    expect(quotaExceeded("free", "manual_refresh", 0, 1)).toBe(true);
    expect(quotaExceeded("pro", "manual_refresh", 19, 1)).toBe(false);
    expect(quotaExceeded("pro", "manual_refresh", 20, 1)).toBe(true);
    expect(quotaExceeded("max", "manual_refresh", 40, 1)).toBe(true);
    expect(
      quotaExceeded("pro", "lookup", { lookup: 0, manual_refresh: 20, bulk_row: 0 }, 1)
    ).toBe(false);
  });

  it("meters Free with a daily ceiling and monthly pool; Analyst monthly only", () => {
    const july = new Date("2026-07-15T12:00:00Z");
    expect(utcDaysInMonth(july)).toBe(31);
    expect(dailyAllowanceFromMonthly(600, july)).toBe(Math.ceil(600 / 31));
    expect(usageLimitForPlan("free", "lookup", july)).toBe(10);
    expect(usageLimitForPlan("pro", "lookup", july)).toBe(Number.POSITIVE_INFINITY);
    expect(usageLimitForPlan("max", "lookup", july)).toBe(Number.POSITIVE_INFINITY);
    expect(usageLimitForPlan("free", "manual_refresh", july)).toBe(0);

    expect(quotaExceeded("free", "lookup", 9, 1, july)).toBe(false);
    expect(quotaExceeded("free", "lookup", 10, 1, july)).toBe(true);
    expect(monthlyQuotaExceeded("free", "lookup", 39, 1)).toBe(false);
    expect(monthlyQuotaExceeded("free", "lookup", 40, 1)).toBe(true);
    expect(monthlyQuotaExceeded("pro", "lookup", 599, 1)).toBe(false);
    expect(monthlyQuotaExceeded("pro", "lookup", 600, 1)).toBe(true);
  });

  it("applies monthly shared-pool hard caps", () => {
    expect(monthlyQuotaExceeded("free", "lookup", 40, 1)).toBe(true);
    expect(monthlyQuotaExceeded("pro", "lookup", 600, 1)).toBe(true);
    expect(monthlyQuotaExceeded("pro", "brief", 1_000_000, 1)).toBe(false);
  });

  it("Free meters the UTC day; Analyst meters the month", () => {
    expect(usageResetCadence("free")).toBe("daily");
    expect(usageResetCadence("pro")).toBe("monthly");
    expect(usageResetCadence("max")).toBe("monthly");

    const anchor = new Date("2026-07-15T12:00:00Z");
    const monthly = currentUsagePeriodStart(anchor);
    const dayStart = startOfUtcDay(anchor).toISOString();
    expect(usagePeriodStartForPlan("free", monthly, anchor).toISOString()).toBe(dayStart);
    expect(usagePeriodStartForPlan("pro", monthly, anchor).toISOString()).toBe(
      monthly.toISOString()
    );
  });

  it("summary reports Free daily + monthly windows", () => {
    const start = startOfUtcDay(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({
      plan: "free",
      periodStart: start,
      used: { lookup: 3, agent_message: 2, bulk_row: 0, manual_refresh: 0 },
      monthlyUsed: { lookup: 12, agent_message: 2, bulk_row: 0 },
    });
    expect(summary.resetCadence).toBe("daily");
    expect(summary.sharedUsed).toBe(5);
    expect(summary.sharedLimit).toBe(10);
    expect(summary.dailySharedUsed).toBe(5);
    expect(summary.dailySharedLimit).toBe(10);
    expect(summary.monthlySharedUsed).toBe(14);
    expect(summary.monthlySharedLimit).toBe(40);
    expect(summary.limits.manual_refresh).toBe(0);
    expect(new Date(summary.periodEnd).getTime() - new Date(summary.periodStart).getTime()).toBe(
      24 * 60 * 60 * 1000
    );
  });

  it("summary reports monthly lookups for Analyst", () => {
    const start = currentUsagePeriodStart(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({
      plan: "pro",
      periodStart: start,
      used: { lookup: 10 },
      dailyUsed: { lookup: 2 },
    });
    expect(summary.resetCadence).toBe("monthly");
    expect(summary.sharedLimit).toBe(600);
    expect(summary.monthlySharedLimit).toBe(600);
    expect(summary.dailySharedLimit).toBe(Number.POSITIVE_INFINITY);
    expect(summary.limits.manual_refresh).toBe(20);
    expect(IDE_PLAN_LIMITS.max.lookupsMonthly).toBe(3_000);
    expect(IDE_PLAN_LIMITS.max.manualRefreshes).toBe(40);
  });

  it("gates Free export to markdown only", () => {
    expect(IDE_PLAN_LIMITS.free.exportFormats).toEqual(["markdown"]);
    expect(IDE_PLAN_LIMITS.pro.exportFormats).toEqual(["markdown", "csv", "stix"]);
    expect(IDE_PLAN_LIMITS.free.historyLimit).toBe(10);
  });
});

describe("disposable email blocklist", () => {
  it("blocks known disposable domains", () => {
    expect(isDisposableEmail("user@mailinator.com")).toBe(true);
    expect(isDisposableEmail("user@company.com")).toBe(false);
  });
});

describe("MITRE inference from enrichment", () => {
  it("maps scanning context to recon techniques", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      sources: [
        {
          kind: "greynoise",
          displayName: "GreyNoise",
          vendor: "GreyNoise",
          status: "success",
          claims: [
            {
              externalId: "gn-1",
              indicatorType: "ip",
              indicatorValue: "203.0.113.1",
              claimType: "reputation_assertion",
              claimSummary: "classified as scanner and port scan activity",
              sourceConfidence: 0.8,
              observedAt: "2026-01-01T00:00:00Z",
              assertedAt: "2026-01-01T00:00:00Z",
              signal: "supporting",
              hints: { tags: ["scanner", "port scan"] },
            },
          ],
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 1,
    };
    const result = inferMitreTechniquesFromEnrichment(enrichment);
    expect(result.activityClass).toBe("scanning");
    expect(result.techniqueIds).toContain("T1595.001");
    expect(result.techniqueIds).not.toContain("T1595.002");
  });

  it("differentiates enrichment context in compare-style lookups", () => {
    const portScan: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.1",
      sources: [
        {
          kind: "greynoise",
          displayName: "GreyNoise",
          vendor: "GreyNoise",
          status: "success",
          claims: [
            {
              externalId: "gn-port",
              indicatorType: "ip",
              indicatorValue: "203.0.113.1",
              claimType: "reputation_assertion",
              claimSummary: "port scan activity against SSH",
              sourceConfidence: 0.8,
              observedAt: "2026-01-01T00:00:00Z",
              assertedAt: "2026-01-01T00:00:00Z",
              signal: "supporting",
              hints: { tags: ["port scan"] },
            },
          ],
        },
      ],
      claims: [],
      filledClaimTypes: [],
      durationMs: 1,
    };
    const vulnScan: EnrichmentResult = {
      ...portScan,
      indicatorValue: "203.0.113.2",
      sources: [
        {
          ...portScan.sources[0]!,
          claims: [
            {
              ...portScan.sources[0]!.claims[0]!,
              externalId: "gn-vuln",
              indicatorValue: "203.0.113.2",
              claimSummary: "vulnerability scanning against web services",
              hints: { tags: ["vulnerability scan"] },
            },
          ],
        },
      ],
    };

    const portTechniques = inferTechniqueIdsFromEnrichment(portScan, "scanning");
    const vulnTechniques = inferTechniqueIdsFromEnrichment(vulnScan, "scanning");
    expect(portTechniques).toEqual(["T1595.001"]);
    expect(vulnTechniques).toEqual(["T1595.002"]);
    expect(portTechniques).not.toEqual(vulnTechniques);
  });
});
