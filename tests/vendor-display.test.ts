import { describe, expect, it } from "vitest";
import {
  buildVendorDisplayPanels,
  enrichmentSourceHasDisplayableData,
  filterEnrichmentSourcesForResourceList,
  hasVendorDisplayData,
  isEnrichmentSourceVisibleInResourceList,
} from "@/lib/enrichment/vendor-display";
import type { EnrichmentResult } from "@/lib/enrichment/types";

const skippedSource = {
  kind: "greynoise" as const,
  displayName: "GreyNoise",
  vendor: "GreyNoise",
  status: "skipped" as const,
  claims: [],
  message: "No API credentials configured",
};

const successSource = {
  kind: "greynoise" as const,
  displayName: "GreyNoise",
  vendor: "GreyNoise",
  status: "success" as const,
  claims: [
    {
      externalId: "gn:1",
      indicatorType: "ip" as const,
      indicatorValue: "1.2.3.4",
      claimType: "reputation_assertion" as const,
      claimSummary: "GreyNoise: malicious",
      sourceConfidence: 0.8,
      observedAt: "2026-01-01T00:00:00.000Z",
      assertedAt: "2026-01-01T00:00:00.000Z",
      signal: "supporting" as const,
    },
  ],
};

const emptySource = {
  kind: "abuse_ch" as const,
  displayName: "Abuse.ch (URLhaus · ThreatFox · MalwareBazaar)",
  vendor: "Abuse.ch",
  status: "empty" as const,
  claims: [],
  message: "Source returned no records for this indicator.",
};

describe("vendor display filters", () => {
  it("hides skipped, empty, and error sources from resource lists when unavailable", () => {
    expect(isEnrichmentSourceVisibleInResourceList(skippedSource, { hideUnavailable: true })).toBe(
      false
    );
    expect(isEnrichmentSourceVisibleInResourceList(emptySource)).toBe(false);
    expect(
      isEnrichmentSourceVisibleInResourceList(
        { ...emptySource, status: "error", message: "Shodan rejected the API key" },
        {}
      )
    ).toBe(false);
    expect(isEnrichmentSourceVisibleInResourceList(successSource)).toBe(true);
    expect(
      filterEnrichmentSourcesForResourceList([skippedSource, emptySource, successSource], {
        hideUnavailable: true,
      }).map((s) => s.kind)
    ).toEqual(["greynoise"]);
  });

  it("hides skipped and error sources", () => {
    expect(enrichmentSourceHasDisplayableData(skippedSource)).toBe(false);
    expect(enrichmentSourceHasDisplayableData(successSource)).toBe(true);
  });

  it("shows structured vendors only when context exists", () => {
    expect(
      enrichmentSourceHasDisplayableData(
        { ...skippedSource, kind: "virustotal", displayName: "VirusTotal" },
        {}
      )
    ).toBe(false);
    expect(
      enrichmentSourceHasDisplayableData(
        { ...skippedSource, kind: "virustotal", displayName: "VirusTotal" },
        { virustotal: { peers: [], metadataSummary: "US hosting" } }
      )
    ).toBe(true);
  });

  it("builds panels from evidence context without failed enrichment rows", () => {
    const enrichment: EnrichmentResult = {
      indicatorType: "ip",
      indicatorValue: "1.2.3.4",
      durationMs: 10,
      claims: [],
      filledClaimTypes: [],
      sources: [skippedSource, successSource],
    };

    const panels = buildVendorDisplayPanels({
      enrichment,
      abuseipdbContext: {
        abuseConfidenceScore: 50,
        totalReports: 2,
        categorySummary: [],
        reports: [],
      },
    });

    expect(panels.map((p) => (p.type === "source" ? p.source.kind : p.type))).toEqual([
      "abuseipdb",
      "greynoise",
    ]);
    expect(
      hasVendorDisplayData({
        enrichment,
        abuseipdbContext: {
          abuseConfidenceScore: 50,
          totalReports: 2,
          categorySummary: [],
          reports: [],
        },
      })
    ).toBe(true);
    expect(hasVendorDisplayData({ enrichment: { ...enrichment, sources: [skippedSource] } })).toBe(
      false
    );
  });
});
