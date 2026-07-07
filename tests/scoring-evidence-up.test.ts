import { describe, expect, it } from "vitest";
import { bucketFromScore, computeVerdict } from "@/lib/scoring";
import { inferActivityFromEnrichment } from "@/lib/ide/mitre-infer";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const vtSource = makeSource({
  id: "src_vt",
  name: "VirusTotal",
  category: "vendor",
  reliability: 0.7,
  independentDimension: "av_aggregator",
});

function makeDomainEnrichment(
  claimSummary: string,
  signal: "supporting" | "contradicting" | "neutral"
): EnrichmentResult {
  return {
    indicatorType: "domain",
    indicatorValue: "solcool.com",
    sources: [
      {
        kind: "virustotal",
        displayName: "VirusTotal",
        vendor: "Google",
        status: "success",
        claims: [
          {
            externalId: "vt:1",
            indicatorType: "domain",
            indicatorValue: "solcool.com",
            claimType: "reputation_assertion",
            claimSummary,
            sourceConfidence: 0.35,
            observedAt: NOW.toISOString(),
            assertedAt: NOW.toISOString(),
            signal,
          },
        ],
      },
    ],
    claims: [],
    filledClaimTypes: [],
    durationMs: 12,
  };
}

describe("evidence-up scoring (base 0)", () => {
  it("scores weak VT dissent as low partial credit, not zero", () => {
    const indicator = makeIndicator({ type: "domain", value: "solcool.com" });
    const evidence = [
      makeEvidence({
        subjectId: indicator.id,
        sourceId: vtSource.id,
        claimType: "reputation_assertion",
        signal: "neutral",
        sourceConfidence: 0.35,
        claimValue: "VirusTotal: 5 malicious · 1 suspicious · 85 harmless (91 engines)",
        chainOfCustody: [{ at: NOW.toISOString(), by: vtSource.id, action: "enriched" }],
      }),
    ];
    const verdict = computeVerdict(
      indicator,
      evidence,
      { [vtSource.id]: vtSource },
      NOW,
      { scoringScope: "external" }
    );

    expect(verdict.score).toBeGreaterThan(40);
    expect(verdict.score).toBeLessThan(250);
    expect(bucketFromScore(verdict.score)).toBe("low");
  });

  it("infers malware distribution when weak VT dissent is supporting", () => {
    const enrichment = makeDomainEnrichment(
      "VirusTotal: 5 malicious · 1 suspicious · 85 harmless (91 engines)",
      "supporting"
    );
    expect(inferActivityFromEnrichment(enrichment)).toBe("malware_distribution");
  });

  it("infers malware distribution when VT reputation is supporting", () => {
    const enrichment = makeDomainEnrichment(
      "VirusTotal: 18 malicious · 2 suspicious · 10 harmless (91 engines)",
      "supporting"
    );
    expect(inferActivityFromEnrichment(enrichment)).toBe("malware_distribution");
  });
});
