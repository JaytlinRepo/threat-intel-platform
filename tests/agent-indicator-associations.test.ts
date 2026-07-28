import { describe, expect, it } from "vitest";
import {
  extractIndicatorAssociations,
  parseMalwareFamilyFromSummary,
} from "@/lib/agent/research-tools/indicator-associations";
import {
  runAssociatedIocLookupTool,
  formatAssociationDeliverReply,
} from "@/lib/agent/research-tools/associated-ioc-lookup";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

const NOW = "2026-07-17T00:00:00.000Z";

function malwareClaim(summary: string): NormalizedClaim {
  return {
    externalId: `abusech:${summary}`,
    indicatorType: "ip",
    indicatorValue: "203.91.75.89",
    claimType: "malware_association",
    claimSummary: summary,
    sourceConfidence: 0.75,
    observedAt: NOW,
    assertedAt: NOW,
    signal: "supporting",
  };
}

function enrichmentWith(input: {
  claims?: NormalizedClaim[];
  sourceClaims?: NormalizedClaim[];
  cveIds?: string[];
}): EnrichmentResult {
  return {
    indicatorType: "ip",
    indicatorValue: "203.91.75.89",
    durationMs: 1,
    filledClaimTypes: ["malware_association"],
    claims: input.claims ?? [],
    sources: input.sourceClaims
      ? [{ kind: "abuse_ch", displayName: "abuse.ch", vendor: "abuse.ch", status: "success", claims: input.sourceClaims }]
      : [],
    cveReferences: input.cveIds?.map((cveId) => ({
      cveId,
      nvd: { cveId, description: "", cvssV3Severity: "CRITICAL" } as never,
      kev: { cveId } as never,
    })),
  } as EnrichmentResult;
}

describe("parseMalwareFamilyFromSummary", () => {
  it("pulls the family out of a ThreatFox summary", () => {
    expect(parseMalwareFamilyFromSummary("ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)")).toBe(
      "Cobalt Strike"
    );
    expect(parseMalwareFamilyFromSummary("ThreatFox: botnet_cc · QakBot (confidence 75%)")).toBe(
      "QakBot"
    );
  });

  it("rejects a bare threat-type token", () => {
    expect(parseMalwareFamilyFromSummary("ThreatFox: botnet_cc")).toBeNull();
  });
});

describe("extractIndicatorAssociations", () => {
  it("collects malware families (deduped) from claims and source claims + CVEs", () => {
    const enrichment = enrichmentWith({
      claims: [malwareClaim("ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)")],
      sourceClaims: [
        malwareClaim("ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)"), // dup
        malwareClaim("MalwareBazaar: QakBot sample"),
      ],
      cveIds: ["CVE-2023-23397"],
    });
    const assoc = extractIndicatorAssociations(enrichment);
    expect(assoc.malwareFamilies.map((m) => m.family).sort()).toEqual(["Cobalt Strike", "QakBot"]);
    expect(assoc.cves).toHaveLength(1);
    expect(assoc.cves[0].detail).toContain("CVE-2023-23397");
    expect(assoc.cves[0].detail).toContain("CRITICAL");
    expect(assoc.cves[0].detail).toContain("CISA KEV");
  });

  it("is empty for enrichment with no malware/CVE evidence", () => {
    expect(extractIndicatorAssociations(enrichmentWith({})).malwareFamilies).toHaveLength(0);
    expect(extractIndicatorAssociations(null).cves).toHaveLength(0);
  });

  it("collects contextual families from associated-file document_reference hints", () => {
    const enrichment = enrichmentWith({
      sourceClaims: [
        {
          externalId: "otx:associated_files:ip:203.91.75.89",
          indicatorType: "ip",
          indicatorValue: "203.91.75.89",
          claimType: "document_reference",
          claimSummary:
            "Associated files (1) · family labels: ConnectWise (associated file — not a verdict on this indicator)",
          sourceConfidence: 0.4,
          observedAt: NOW,
          assertedAt: NOW,
          signal: "neutral",
          hints: {
            associatedIndicators: [
              {
                type: "hash_sha256",
                value: "f7a8990967451895c005989eb9d865b1527b280fee281277e6febdd360e66297",
                relation: "associated file",
              },
            ],
            malwareFamilies: ["ConnectWise"],
          },
        },
      ],
    });
    const assoc = extractIndicatorAssociations(enrichment);
    expect(assoc.malwareFamilies).toEqual([
      expect.objectContaining({
        family: "ConnectWise",
        contextual: true,
      }),
    ]);
  });

  it("prefers scored malware_association over contextual label for the same family", () => {
    const enrichment = enrichmentWith({
      claims: [malwareClaim("ThreatFox: botnet_cc · ConnectWise (confidence 75%)")],
      sourceClaims: [
        {
          externalId: "otx:associated_files:ip:203.91.75.89",
          indicatorType: "ip",
          indicatorValue: "203.91.75.89",
          claimType: "document_reference",
          claimSummary: "Associated files (1) · family labels: ConnectWise",
          sourceConfidence: 0.4,
          observedAt: NOW,
          assertedAt: NOW,
          signal: "neutral",
          hints: { malwareFamilies: ["ConnectWise"] },
        },
      ],
    });
    const assoc = extractIndicatorAssociations(enrichment);
    expect(assoc.malwareFamilies).toHaveLength(1);
    expect(assoc.malwareFamilies[0]?.contextual).toBe(false);
  });
});

describe("associated-ioc tool surfaces malware + CVE associations (the C2 case)", () => {
  const enrichment = enrichmentWith({
    claims: [malwareClaim("ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)")],
    cveIds: ["CVE-2023-23397"],
  });

  // A generic association question (no literal "CVE" — that would route to the
  // CVE-lookup tool). The association tool surfaces malware families AND CVE links.
  const ctx = {
    question: "what is 203.91.75.89 associated with?",
    surface: "analyst_ide" as const,
    lookupSession: {
      sessionId: "s1",
      value: "203.91.75.89",
      normalizedValue: "203.91.75.89",
      indicatorType: "ip" as const,
      hasBrief: false,
      hasEnrichment: true,
      vendorSourceCount: 1,
      evidenceCount: 3,
      enrichment,
    },
  };

  it("returns a tool result with malware and CVE association claims", () => {
    const tool = runAssociatedIocLookupTool(ctx as never);
    expect(tool).not.toBeNull();
    const facts = tool!.claims.map((c) => c.fact).join("\n");
    expect(facts).toMatch(/Malware family:.*Cobalt Strike/);
    expect(facts).toMatch(/Linked CVE:.*CVE-2023-23397/);
  });

  it("the compact reply names the malware family and CVE", () => {
    const tool = runAssociatedIocLookupTool(ctx as never)!;
    const reply = formatAssociationDeliverReply({ value: "203.91.75.89", tool, webCitationCount: 0 });
    expect(reply).toMatch(/Cobalt Strike/);
    expect(reply).toMatch(/CVE-2023-23397/);
    expect(reply).not.toMatch(/No malware, CVE, or IOC associations/);
  });
});
