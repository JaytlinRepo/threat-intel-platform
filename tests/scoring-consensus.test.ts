import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import {
  applySourceConsensusToEvidenceDelta,
  sourceConsensusMultiplier,
} from "@/lib/scoring-consensus";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

describe("sourceConsensusMultiplier", () => {
  it("returns 0 when no source takes a decisive direction", () => {
    expect(
      sourceConsensusMultiplier({ supporting: 0, contradicting: 0, neutral: 2 }, 12)
    ).toBe(0);
  });

  it("returns 0 for a positive weighted total without a supporting source", () => {
    expect(
      sourceConsensusMultiplier({ supporting: 0, contradicting: 1, neutral: 0 }, 8)
    ).toBe(0);
  });

  it("returns 1 when one supporting source is the only decisive voice", () => {
    expect(
      sourceConsensusMultiplier({ supporting: 1, contradicting: 0, neutral: 0 }, 10)
    ).toBe(1);
  });

  it("dampens a lone malicious source against multiple clean sources", () => {
    expect(
      sourceConsensusMultiplier({ supporting: 1, contradicting: 3, neutral: 0 }, 20)
    ).toBeCloseTo(0.25, 5);
  });

  it("does not treat three malicious sources like four when one vendor dissents", () => {
    expect(
      sourceConsensusMultiplier({ supporting: 3, contradicting: 1, neutral: 0 }, 40)
    ).toBeCloseTo(0.75, 5);
  });
});

describe("split-vendor scoring", () => {
  const vt = makeSource({
    id: "src_vt",
    name: "VirusTotal",
    category: "vendor",
    reliability: 0.7,
    independentDimension: "av_aggregator",
  });
  const abuse = makeSource({
    id: "src_abuseipdb",
    name: "AbuseIPDB",
    category: "vendor",
    reliability: 0.78,
    independentDimension: "community_reports",
  });
  const greynoise = makeSource({
    id: "src_greynoise",
    name: "GreyNoise",
    category: "vendor",
    reliability: 0.94,
    independentDimension: "internet_scanning",
  });
  const otx = makeSource({
    id: "src_otx",
    name: "AlienVault OTX",
    category: "vendor",
    reliability: 0.72,
    independentDimension: "community_pulses",
  });

  function vendorChain(sourceId: string) {
    return [{ at: NOW.toISOString(), by: sourceId, action: "enriched" as const }];
  }

  it("scores higher when all vendors agree malicious than when one dissents", () => {
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.50" });
    const unanimous = [
      makeEvidence({
        id: "ev_vt",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: vt.id,
        sourceConfidence: 0.9,
        claimValue: "VirusTotal: 30 malicious · 0 suspicious · 10 harmless (40 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: abuse.id,
        sourceConfidence: 0.88,
        claimValue: "AbuseIPDB: 92% abuse confidence · 18 reports (90d)",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_gn",
        claimType: "greynoise_classification",
        signal: "supporting",
        sourceId: greynoise.id,
        sourceConfidence: 0.85,
        claimValue: "GreyNoise: malicious · last seen 2026-07-07",
        chainOfCustody: vendorChain(greynoise.id),
      }),
    ];
    const split = [
      unanimous[0]!,
      makeEvidence({
        id: "ev_abuse_clean",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: abuse.id,
        sourceConfidence: 0.9,
        claimValue: "AbuseIPDB: 0% abuse confidence · no reports",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_gn_clean",
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
        sourceConfidence: 0.8,
        claimValue: "GreyNoise: benign · last seen 2026-07-07",
        chainOfCustody: vendorChain(greynoise.id),
      }),
      makeEvidence({
        id: "ev_otx_clean",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: otx.id,
        sourceConfidence: 0.75,
        claimValue: "AlienVault OTX: no pulses",
        chainOfCustody: vendorChain(otx.id),
      }),
    ];
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise, [otx.id]: otx };

    const unanimousVerdict = computeVerdict(indicator, unanimous, sources, NOW, {
      scoringScope: "external",
    });
    const splitVerdict = computeVerdict(indicator, split, sources, NOW, {
      scoringScope: "external",
    });

    expect(unanimousVerdict.score).toBeGreaterThan(splitVerdict.score);
    expect(splitVerdict.score).toBeGreaterThan(0);
    expect(splitVerdict.assembly.sourceConsensusMultiplier).toBeLessThan(
      unanimousVerdict.assembly.sourceConsensusMultiplier
    );
  });

  it("requires a supporting source before evidence can elevate the score", () => {
    const indicator = makeIndicator({ type: "ip" });
    const evidence = [
      makeEvidence({
        id: "ev_clean_vt",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: vt.id,
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_clean_abuse",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: abuse.id,
        chainOfCustody: vendorChain(abuse.id),
      }),
    ];
    const { evidenceDelta, multiplier } = applySourceConsensusToEvidenceDelta({
      indicatorId: indicator.id,
      evidence,
      sources: { [vt.id]: vt, [abuse.id]: abuse },
      breakdown: {
        dimensions: [
          {
            dimension: "av",
            factors: 2,
            topContribution: -8,
            discountedTotal: -14,
            effectiveN: 1.5,
          },
        ],
        effectiveN: 1.5,
        rawN: 2,
        disagreement: 0,
        weightedTotal: -14,
        naiveTotal: -14,
      },
      coefficient: 12,
    });

    expect(multiplier).toBe(0);
    expect(evidenceDelta).toBe(0);
  });
});
