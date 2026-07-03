import { describe, expect, it } from "vitest";
import {
  buildUsageSummary,
  currentUsagePeriodStart,
  quotaExceeded,
  quotaRemaining,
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

  it("detects quota exhaustion", () => {
    expect(quotaExceeded("free", "lookup", 25)).toBe(true);
    expect(quotaExceeded("free", "lookup", 24, 1)).toBe(false);
    expect(quotaRemaining("max", "brief", 100)).toBe(Number.POSITIVE_INFINITY);
  });

  it("builds a monthly usage summary", () => {
    const start = currentUsagePeriodStart(new Date("2026-07-15T12:00:00Z"));
    const summary = buildUsageSummary({
      plan: "free",
      periodStart: start,
      used: { lookup: 3 },
    });
    expect(summary.used.lookup).toBe(3);
    expect(summary.limits.lookup).toBe(25);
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
