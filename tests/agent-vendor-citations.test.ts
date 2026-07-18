import { describe, expect, it } from "vitest";
import {
  enrichmentVendorCitations,
  threatFoxFamilyCitation,
} from "@/lib/agent/vendor-citations";
import type { EnrichmentResult } from "@/lib/enrichment/types";

describe("threatFoxFamilyCitation", () => {
  it("links to the family's ThreatFox browse page", () => {
    expect(threatFoxFamilyCitation("win.cobalt_strike", "Cobalt Strike")).toEqual({
      title: "ThreatFox · Cobalt Strike",
      url: "https://threatfox.abuse.ch/browse/malware/win.cobalt_strike/",
      snippet: "ThreatFox tracked IOCs for Cobalt Strike",
      origin: "vendor",
    });
  });
});

function source(
  kind: EnrichmentResult["sources"][number]["kind"],
  displayName: string,
  status: EnrichmentResult["sources"][number]["status"],
  hasClaim = true
): EnrichmentResult["sources"][number] {
  return {
    kind,
    displayName,
    vendor: displayName,
    status,
    claims: hasClaim
      ? ([{ externalId: `${kind}:1` }] as unknown as EnrichmentResult["sources"][number]["claims"])
      : [],
  };
}

describe("enrichmentVendorCitations", () => {
  const enrichment = {
    indicatorType: "ip",
    indicatorValue: "203.91.75.89",
    claims: [],
    filledClaimTypes: [],
    durationMs: 1,
    sources: [
      source("virustotal", "VirusTotal", "success"),
      source("alienvault_otx", "AlienVault OTX", "success"),
      source("abuseipdb", "AbuseIPDB", "success"),
      source("greynoise", "GreyNoise", "empty"), // dropped: no data
      source("shodan", "Shodan", "success", false), // dropped: no claims
    ],
  } as unknown as EnrichmentResult;

  it("emits one vendor source link per successful vendor with a public URL", () => {
    const cites = enrichmentVendorCitations(enrichment, "ip", "203.91.75.89");
    const byLabel = Object.fromEntries(cites.map((c) => [c.title.split(" ·")[0], c.url]));
    expect(byLabel["VirusTotal"]).toBe("https://www.virustotal.com/gui/ip-address/203.91.75.89");
    expect(byLabel["AbuseIPDB"]).toBe("https://www.abuseipdb.com/check/203.91.75.89");
    expect(byLabel["AlienVault OTX"]).toContain("otx.alienvault.com/indicator/IPv4/203.91.75.89");
    expect(cites.every((c) => c.origin === "vendor")).toBe(true);
    // GreyNoise (empty) and Shodan (no claims) produce no citation.
    expect(byLabel["GreyNoise"]).toBeUndefined();
  });

  it("returns nothing when there is no enrichment", () => {
    expect(enrichmentVendorCitations(null, "ip", "1.1.1.1")).toEqual([]);
  });
});
