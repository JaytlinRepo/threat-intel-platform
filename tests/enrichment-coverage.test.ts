import { describe, expect, it } from "vitest";
import { buildDeferredEnrichmentCoverage } from "@/lib/enrichment/enrichment-coverage";
import { planVendorEnrichmentTools } from "@/lib/enrichment/vendor-tools";
import type { EnrichmentResult } from "@/lib/enrichment/types";

function makeIpEnrichment(sources: EnrichmentResult["sources"]): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "1.2.3.4",
    durationMs: 10,
    claims: sources.flatMap((source) => source.claims),
    filledClaimTypes: [],
    toolPlan: planVendorEnrichmentTools({ indicatorType: "ip", mode: "standard" }),
    sources,
  };
}

describe("buildDeferredEnrichmentCoverage", () => {
  it("lists comprehensive-only tools not queried in a standard IP lookup", () => {
    const enrichment = makeIpEnrichment([
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: [],
      },
    ]);

    const deferred = buildDeferredEnrichmentCoverage({
      indicatorType: "ip",
      enrichment,
    });

    expect(deferred.map((row) => row.kind)).toEqual([
      "shodan",
      "mandiant",
      "recorded_future",
      "misp",
    ]);
  });

  it("returns nothing when comprehensive tools were invoked", () => {
    const enrichment = makeIpEnrichment([
      {
        kind: "shodan",
        displayName: "Shodan",
        vendor: "Shodan",
        status: "success",
        claims: [],
      },
    ]);

    const deferred = buildDeferredEnrichmentCoverage({
      indicatorType: "ip",
      enrichment: {
        ...enrichment,
        toolPlan: planVendorEnrichmentTools({ indicatorType: "ip", mode: "comprehensive" }),
      },
    });

    expect(deferred).toEqual([]);
  });

  it("infers standard plan when enrichment has no toolPlan", () => {
    const deferred = buildDeferredEnrichmentCoverage({
      indicatorType: "url",
      enrichment: null,
    });

    expect(deferred.map((row) => row.kind)).toEqual(["mandiant", "recorded_future", "misp"]);
  });
});
