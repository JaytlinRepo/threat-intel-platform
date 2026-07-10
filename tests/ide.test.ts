import { describe, expect, it } from "vitest";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  dailyAllowanceFromMonthly,
  monthlyQuotaExceeded,
  quotaExceeded,
  quotaRemaining,
  startOfUtcDay,
  usageLimitForPlan,
  usagePeriodStartForPlan,
  usageResetCadence,
  utcDaysInMonth,
} from "@/lib/ide/usage-math";
import { IDE_PLAN_LIMITS } from "@/lib/ide/plans";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";
import { inferMitreTechniquesFromEnrichment, inferTechniqueIdsFromEnrichment } from "@/lib/ide/mitre-infer";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("IDE plan quotas", () => {
  it("allows bulk on every tier; paid tiers still have bulk", () => {
    expect(IDE_PLAN_LIMITS.free.bulkLookup).toBe(true);
    expect(IDE_PLAN_LIMITS.pro.bulkLookup).toBe(true);
    expect(IDE_PLAN_LIMITS.max.bulkLookup).toBe(true);
  });

  it("detects quota exhaustion against the free daily allowance", () => {
    const dailyLimit = IDE_PLAN_LIMITS.free.lookups;
    expect(quotaExceeded("free", "lookup", dailyLimit)).toBe(true);
    expect(quotaExceeded("free", "lookup", dailyLimit - 1, 1)).toBe(false);
    expect(quotaRemaining("max", "brief", 100)).toBe(Number.POSITIVE_INFINITY);
  });

  it("shares lookups and bulk rows; agent tokens are a separate budget", () => {
    const dailyLookups = IDE_PLAN_LIMITS.free.lookups;
    expect(
      quotaExceeded("free", "lookup", { lookup: dailyLookups - 1, bulk_row: 0 }, 1)
    ).toBe(false);
    expect(
      quotaExceeded("free", "lookup", { lookup: 4, bulk_row: 6 }, 1)
    ).toBe(true);
    // Agent tokens do not burn the lookup pool.
    expect(
      quotaExceeded("free", "lookup", { lookup: 0, agent_message: 50_000, bulk_row: 0 }, 1)
    ).toBe(false);

    const tokenLimit = IDE_PLAN_LIMITS.free.agentTokens;
    expect(quotaExceeded("free", "agent_message", { agent_message: 40_000 }, 15_000)).toBe(
      true
    );
    expect(quotaExceeded("free", "agent_message", { agent_message: 40_000 }, 5_000)).toBe(
      false
    );
    expect(quotaRemaining("free", "agent_message", { agent_message: 10_000 })).toBe(
      tokenLimit - 10_000
    );
    expect(quotaExceeded("max", "agent_message", { agent_message: 5_000_000 }, 1)).toBe(
      true
    );
  });

  it("limits manual refresh separately from lookups", () => {
    expect(IDE_PLAN_LIMITS.free.manualRefreshes).toBe(0);
    expect(IDE_PLAN_LIMITS.pro.manualRefreshes).toBe(10);
    expect(IDE_PLAN_LIMITS.max.manualRefreshes).toBe(20);
    expect(quotaExceeded("free", "manual_refresh", 0, 1)).toBe(true);
    expect(quotaExceeded("pro", "manual_refresh", 9, 1)).toBe(false);
    expect(quotaExceeded("pro", "manual_refresh", 10, 1)).toBe(true);
    expect(quotaExceeded("max", "manual_refresh", 20, 1)).toBe(true);
    // Manual refresh does not burn the lookup pool.
    expect(
      quotaExceeded("pro", "lookup", { lookup: 0, manual_refresh: 10, bulk_row: 0 }, 1)
    ).toBe(false);
  });

  it("paces Pro/Max monthly agent tokens into a daily allowance; lookups stay full daily", () => {
    const july = new Date("2026-07-15T12:00:00Z");
    expect(utcDaysInMonth(july)).toBe(31);
    expect(dailyAllowanceFromMonthly(500_000, july)).toBe(Math.ceil(500_000 / 31));
    expect(usageLimitForPlan("pro", "lookup", july)).toBe(30);
    expect(usageLimitForPlan("max", "lookup", july)).toBe(100);
    expect(usageLimitForPlan("pro", "agent_message", july)).toBe(Math.ceil(500_000 / 31));
    expect(usageLimitForPlan("max", "agent_message", july)).toBe(Math.ceil(1_500_000 / 31));
    expect(usageLimitForPlan("free", "lookup", july)).toBe(10);
    expect(usageLimitForPlan("free", "agent_message", july)).toBe(50_000);
    expect(usageLimitForPlan("free", "manual_refresh", july)).toBe(0);

    expect(quotaExceeded("pro", "lookup", 29, 1, july)).toBe(false);
    expect(quotaExceeded("pro", "lookup", 30, 1, july)).toBe(true);
    expect(quotaExceeded("pro", "agent_message", Math.ceil(500_000 / 31), 1, july)).toBe(true);
  });

  it("hard-caps Pro/Max agent tokens against the monthly total only", () => {
    expect(monthlyQuotaExceeded("free", "lookup", 10, 1)).toBe(false);
    expect(monthlyQuotaExceeded("pro", "lookup", 30, 1)).toBe(false);
    expect(monthlyQuotaExceeded("pro", "agent_message", 499_999, 1)).toBe(false);
    expect(monthlyQuotaExceeded("pro", "agent_message", 500_000, 1)).toBe(true);
    expect(monthlyQuotaExceeded("max", "agent_message", 1_500_000, 1)).toBe(true);
    expect(monthlyQuotaExceeded("max", "brief", 1_000_000, 1)).toBe(false);
  });

  it("all plans meter against the UTC day; Pro/Max also have a monthly cap", () => {
    expect(usageResetCadence("free")).toBe("daily");
    expect(usageResetCadence("pro")).toBe("daily");
    expect(usageResetCadence("max")).toBe("daily");

    const anchor = new Date("2026-07-15T12:00:00Z");
    const monthly = currentUsagePeriodStart(anchor);
    const dayStart = startOfUtcDay(anchor).toISOString();
    expect(usagePeriodStartForPlan("free", monthly, anchor).toISOString()).toBe(dayStart);
    expect(usagePeriodStartForPlan("pro", monthly, anchor).toISOString()).toBe(dayStart);
    expect(usagePeriodStartForPlan("max", monthly, anchor).toISOString()).toBe(dayStart);
  });

  it("summary reports the free daily window (period end is 24h out)", () => {
    const start = startOfUtcDay(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({
      plan: "free",
      periodStart: start,
      used: { lookup: 3, agent_message: 12_000, bulk_row: 2, manual_refresh: 0 },
    });
    expect(summary.resetCadence).toBe("daily");
    expect(summary.used.lookup).toBe(3);
    expect(summary.sharedUsed).toBe(5);
    expect(summary.sharedLimit).toBe(IDE_PLAN_LIMITS.free.lookups);
    expect(summary.agentTokensUsed).toBe(12_000);
    expect(summary.agentTokensLimit).toBe(IDE_PLAN_LIMITS.free.agentTokens);
    expect(summary.limits.lookup).toBe(IDE_PLAN_LIMITS.free.lookups);
    expect(summary.limits.agent_message).toBe(IDE_PLAN_LIMITS.free.agentTokens);
    expect(summary.limits.manual_refresh).toBe(0);
    expect(summary.monthlyAgentTokensLimit).toBeNull();
    expect(new Date(summary.periodEnd).getTime() - new Date(summary.periodStart).getTime()).toBe(
      24 * 60 * 60 * 1000
    );
  });

  it("summary reports full daily lookups and paced agent tokens for paid plans", () => {
    const start = startOfUtcDay(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({ plan: "pro", periodStart: start, used: {} });
    expect(summary.resetCadence).toBe("daily");
    expect(summary.limits.lookup).toBe(30);
    expect(summary.sharedLimit).toBe(30);
    expect(summary.limits.manual_refresh).toBe(10);
    expect(summary.agentTokensLimit).toBe(Math.ceil(500_000 / 31));
    expect(summary.monthlyAgentTokensLimit).toBe(500_000);
    expect(IDE_PLAN_LIMITS.max.lookups).toBe(100);
    expect(IDE_PLAN_LIMITS.max.manualRefreshes).toBe(20);
    expect(IDE_PLAN_LIMITS.max.agentTokens).toBe(1_500_000);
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
