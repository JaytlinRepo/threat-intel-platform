import { describe, expect, it } from "vitest";
import { collectLookupRelatedCves } from "@/lib/ide/lookup-related-cves";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

function makeClaim(cveIds: string[]): NormalizedClaim {
  return {
    externalId: "x",
    indicatorType: "ip",
    indicatorValue: "1.2.3.4",
    claimType: "reputation_assertion",
    claimSummary: "host",
    sourceConfidence: 0.5,
    observedAt: "2026-07-01T00:00:00.000Z",
    assertedAt: "2026-07-01T00:00:00.000Z",
    signal: "supporting",
    hints: {
      cveLinks: cveIds.map((cveId) => ({
        cveId,
        relationshipType: "vendor_attributed" as const,
      })),
    },
  };
}

function makeEnrichment(
  partial: Partial<EnrichmentResult> & Pick<EnrichmentResult, "claims">
): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "1.2.3.4",
    sources: [],
    filledClaimTypes: [],
    durationMs: 1,
    ...partial,
  };
}

describe("collectLookupRelatedCves", () => {
  it("merges claim hints and resolved snapshots, preferring KEV / higher CVSS", () => {
    const rows = collectLookupRelatedCves(
      makeEnrichment({
        claims: [makeClaim(["CVE-2023-23397", "cve-2021-44228"])],
        cveReferences: [
          {
            cveId: "CVE-2023-23397",
            nvd: {
              cveId: "CVE-2023-23397",
              description: "Outlook EoP",
              cvssV3Score: 9.8,
              cvssV3Severity: "CRITICAL",
            },
            kev: {
              cveId: "CVE-2023-23397",
              vendorProject: "Microsoft",
              product: "Outlook",
              vulnerabilityName: "Outlook EoP",
              dateAdded: "2023-03-14",
              shortDescription: "x",
              requiredAction: "Patch",
              dueDate: "2023-04-04",
            },
          },
          {
            cveId: "CVE-2021-44228",
            nvd: {
              cveId: "CVE-2021-44228",
              description: "Log4Shell",
              cvssV3Score: 10,
              cvssV3Severity: "CRITICAL",
            },
          },
        ],
      })
    );

    expect(rows.map((r) => r.cveId)).toEqual(["CVE-2023-23397", "CVE-2021-44228"]);
    expect(rows[0]?.onKev).toBe(true);
    expect(rows[1]?.onKev).toBe(false);
    expect(rows[0]?.cvssV3Score).toBe(9.8);
  });

  it("returns empty when enrichment has no CVE signals", () => {
    expect(
      collectLookupRelatedCves(
        makeEnrichment({
          claims: [
            {
              externalId: "x",
              indicatorType: "ip",
              indicatorValue: "1.2.3.4",
              claimType: "reputation_assertion",
              claimSummary: "clean",
              sourceConfidence: 0.5,
              observedAt: "2026-07-01T00:00:00.000Z",
              assertedAt: "2026-07-01T00:00:00.000Z",
              signal: "contradicting",
            },
          ],
        })
      )
    ).toEqual([]);
  });
});
