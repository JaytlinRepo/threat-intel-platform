import { describe, expect, it } from "vitest";
import { domainAgeTrait } from "@/lib/ide/intel";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function enrichmentWith(summary: string, tag?: string): EnrichmentResult {
  return {
    indicatorType: "domain",
    indicatorValue: "x.example",
    durationMs: 1,
    filledClaimTypes: ["whois_record"],
    sources: [],
    claims: [
      {
        externalId: "rdap:x.example:registration",
        indicatorType: "domain",
        indicatorValue: "x.example",
        claimType: "whois_record",
        claimSummary: summary,
        sourceConfidence: 0.5,
        observedAt: "2026-07-19T00:00:00.000Z",
        assertedAt: "2026-07-19T00:00:00.000Z",
        signal: "neutral",
        ...(tag ? { hints: { tags: [tag] } } : {}),
      },
    ],
  };
}

describe("domainAgeTrait", () => {
  it("emphasizes a newly-registered domain", () => {
    const trait = domainAgeTrait(
      enrichmentWith("Domain registered 2026-07-16 — only 3 days old", "newly-registered")
    );
    expect(trait).toEqual({ id: "domain-age", label: "Domain age", value: "3 days · newly registered" });
  });

  it("shows plain age for an older domain", () => {
    const trait = domainAgeTrait(enrichmentWith("Domain registered 2026-05-09 (71 days old)"));
    expect(trait?.value).toBe("71 days");
  });

  it("returns null when there is no RDAP whois claim", () => {
    const e = enrichmentWith("Domain registered 2026-05-09 (71 days old)");
    e.claims[0]!.externalId = "vt:whois:1"; // not an RDAP claim
    expect(domainAgeTrait(e)).toBeNull();
  });
});
