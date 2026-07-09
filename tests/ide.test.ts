import { describe, expect, it } from "vitest";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  quotaExceeded,
  quotaRemaining,
  startOfUtcDay,
  usagePeriodStartForPlan,
  usageResetCadence,
} from "@/lib/ide/usage-math";
import { IDE_PLAN_LIMITS } from "@/lib/ide/plans";
import { isDisposableEmail } from "@/lib/ide/disposable-domains";
import { inferMitreTechniquesFromEnrichment, inferTechniqueIdsFromEnrichment } from "@/lib/ide/mitre-infer";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("IDE plan quotas", () => {
  it("blocks free tier bulk by plan limits flag", () => {
    expect(IDE_PLAN_LIMITS.free.bulkLookup).toBe(false);
    expect(IDE_PLAN_LIMITS.pro.bulkLookup).toBe(true);
  });

  it("detects quota exhaustion against the free daily allowance", () => {
    const dailyLimit = IDE_PLAN_LIMITS.free.lookups;
    expect(quotaExceeded("free", "lookup", dailyLimit)).toBe(true);
    expect(quotaExceeded("free", "lookup", dailyLimit - 1, 1)).toBe(false);
    expect(quotaRemaining("max", "brief", 100)).toBe(Number.POSITIVE_INFINITY);
  });

  it("free resets daily; paid resets monthly", () => {
    expect(usageResetCadence("free")).toBe("daily");
    expect(usageResetCadence("pro")).toBe("monthly");
    expect(usageResetCadence("max")).toBe("monthly");

    const anchor = new Date("2026-07-15T12:00:00Z");
    const monthly = currentUsagePeriodStart(anchor);
    // Free is counted against today's UTC window, not the monthly billing anchor.
    expect(usagePeriodStartForPlan("free", monthly, anchor).toISOString()).toBe(
      startOfUtcDay(anchor).toISOString()
    );
    expect(usagePeriodStartForPlan("pro", monthly, anchor).toISOString()).toBe(
      monthly.toISOString()
    );
  });

  it("summary reports the free daily window (period end is 24h out)", () => {
    const start = startOfUtcDay(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({
      plan: "free",
      periodStart: start,
      used: { lookup: 3 },
    });
    expect(summary.resetCadence).toBe("daily");
    expect(summary.used.lookup).toBe(3);
    expect(summary.limits.lookup).toBe(IDE_PLAN_LIMITS.free.lookups);
    expect(new Date(summary.periodEnd).getTime() - new Date(summary.periodStart).getTime()).toBe(
      24 * 60 * 60 * 1000
    );
  });

  it("summary reports the monthly window for paid plans", () => {
    const start = currentUsagePeriodStart(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({ plan: "pro", periodStart: start, used: {} });
    expect(summary.resetCadence).toBe("monthly");
    expect(summary.limits.lookup).toBe(IDE_PLAN_LIMITS.pro.lookups);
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
