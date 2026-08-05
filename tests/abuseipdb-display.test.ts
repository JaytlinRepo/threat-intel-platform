import { describe, expect, it } from "vitest";
import {
  abuseipdbContextFromEnrichment,
  abuseipdbContextFromEvidence,
  abuseipdbMetadataSummary,
} from "@/lib/enrichment/abuseipdb-display";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Evidence } from "@/lib/types";
import { sourceIdForKind } from "@/lib/integration-catalog";

const ABUSEIPDB_SOURCE = sourceIdForKind("abuseipdb");

describe("abuseipdbContextFromEnrichment", () => {
  it("reads structured hints from enrichment claims", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "203.0.113.7",
      durationMs: 120,
      filledClaimTypes: ["reputation_assertion"],
      claims: [],
      sources: [
        {
          kind: "abuseipdb",
          displayName: "AbuseIPDB",
          vendor: "AbuseIPDB",
          status: "success",
          claims: [
            {
              externalId: "abuseipdb:203.0.113.7:reputation",
              indicatorType: "ip",
              indicatorValue: "203.0.113.7",
              claimType: "reputation_assertion",
              claimSummary: "AbuseIPDB: 87% abuse confidence · 42 reports (90d)",
              sourceConfidence: 0.87,
              observedAt: "2026-05-15T12:00:00.000Z",
              assertedAt: "2026-05-15T12:00:00.000Z",
              signal: "supporting",
              hints: {
                abuseipdb: {
                  abuseConfidenceScore: 87,
                  totalReports: 42,
                  countryCode: "US",
                  countryName: "United States",
                  categorySummary: [{ id: 18, name: "Brute-Force", count: 3 }],
                  reports: [
                    {
                      reportedAt: "2026-05-15T12:00:00.000Z",
                      comment: "SSH brute force",
                      categoryIds: [18],
                      categoryNames: ["Brute-Force"],
                      reporterCountryCode: "DE",
                    },
                  ],
                },
              },
            },
          ],
        },
      ],
    };

    const ctx = abuseipdbContextFromEnrichment(enrichment);
    expect(ctx?.abuseConfidenceScore).toBe(87);
    expect(ctx?.reports).toHaveLength(1);
    expect(abuseipdbMetadataSummary(ctx!)).toContain("United States");
  });
});

describe("abuseipdbContextFromEvidence", () => {
  it("reconstructs context from persisted evidence rows", () => {
    const evidence: Evidence[] = [
      {
        id: "ev1",
        subjectId: "ind1",
        subjectKind: "indicator",
        sourceId: ABUSEIPDB_SOURCE,
        claimType: "reputation_assertion",
        claimValue: "AbuseIPDB: 55% abuse confidence · 10 reports (90d) · US",
        sourceConfidence: 0.55,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
      {
        id: "ev2",
        subjectId: "ind1",
        subjectKind: "indicator",
        sourceId: ABUSEIPDB_SOURCE,
        claimType: "network_telemetry",
        claimValue:
          "AbuseIPDB network: United States US · Data Center · Example ISP · Tor exit · categories: Brute-Force (2)",
        sourceConfidence: 0.85,
        observedAt: "2026-05-01T00:00:00.000Z",
        assertedAt: "2026-05-01T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "neutral",
      },
      {
        id: "ev3",
        subjectId: "ind1",
        subjectKind: "indicator",
        sourceId: ABUSEIPDB_SOURCE,
        claimType: "human_analyst_assertion",
        claimValue: "AbuseIPDB report: Brute-Force · reporter DE — SSH attempts",
        sourceConfidence: 0.7,
        observedAt: "2026-05-02T00:00:00.000Z",
        assertedAt: "2026-05-02T00:00:00.000Z",
        isTransitive: false,
        chainOfCustody: [],
        signal: "supporting",
      },
    ];

    const ctx = abuseipdbContextFromEvidence("ind1", evidence);
    expect(ctx?.abuseConfidenceScore).toBe(55);
    expect(ctx?.isTor).toBe(true);
    expect(ctx?.reports).toHaveLength(1);
    expect(ctx?.reports[0].comment).toContain("SSH attempts");
  });
});

describe("withAbuseipdbWindowLabels", () => {
  it("stamps the reputation window onto unlabeled distinct reporters", async () => {
    const { withAbuseipdbWindowLabels } = await import("@/lib/enrichment/abuseipdb-display");
    const network =
      "AbuseIPDB network: Germany · 67 distinct reporters · Tor exit";
    const labeled = withAbuseipdbWindowLabels(network, [
      "AbuseIPDB: 100% abuse confidence · 122 reports (90d)",
    ]);
    expect(labeled).toContain("67 distinct reporters (90d)");
    expect(withAbuseipdbWindowLabels(labeled, [])).toBe(labeled);
  });
});
