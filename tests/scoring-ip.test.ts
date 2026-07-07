import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import {
  ipEvidenceCoefficient,
  ipReputationWeightMultiplier,
  IP_EXTERNAL_EVIDENCE_COEFFICIENT,
} from "@/lib/scoring-ip";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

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

function vendorChain(sourceId: string) {
  return [{ at: NOW.toISOString(), by: sourceId, action: "enriched" as const }];
}

describe("ipReputationWeightMultiplier", () => {
  it("boosts contradicting VT reputation when engines unanimously report clean", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "contradicting",
      claimValue: "VirusTotal: 0 malicious · 0 suspicious · 91 harmless (91 engines)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBeGreaterThan(2);
  });

  it("boosts contradicting AbuseIPDB zero-report reputation", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "contradicting",
      claimValue: "AbuseIPDB: 0% abuse confidence · no reports",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(1.85);
  });

  it("does not boost supporting reputation claims", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "AbuseIPDB: 87% abuse confidence · 42 reports (90d)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(1);
  });
});

describe("ipEvidenceCoefficient", () => {
  it("uses a reputation-first coefficient for external IP scoring", () => {
    expect(ipEvidenceCoefficient("ip", "external", 6)).toBe(IP_EXTERNAL_EVIDENCE_COEFFICIENT);
    expect(ipEvidenceCoefficient("domain", "external", 6)).toBe(6);
  });
});

describe("clean multi-vendor IP scoring", () => {
  it("scores well below neutral from Layer 1 vendor consensus alone", () => {
    const indicator = makeIndicator({ type: "ip", value: "61.110.31.24" });
    const evidence = [
      makeEvidence({
        id: "ev_vt",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: vt.id,
        sourceConfidence: 0.95,
        claimValue: "VirusTotal: 0 malicious · 0 suspicious · 91 harmless (91 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: abuse.id,
        sourceConfidence: 0.82,
        claimValue: "AbuseIPDB: 0% abuse confidence · no reports",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_gn",
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceId: greynoise.id,
        sourceConfidence: 0.5,
        claimValue: "GreyNoise: unknown · internet noise · last seen 2026-07-07",
        chainOfCustody: vendorChain(greynoise.id),
      }),
    ];
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };
    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" });

    expect(verdict.score).toBeLessThan(350);
    expect(verdict.score).toBeGreaterThan(120);
    expect(verdict.assembly.evidenceDelta).toBeLessThan(-150);
    expect(verdict.assembly.hashVendorConsensusBonus).toBe(0);
    expect(verdict.decomposition.every((factor) => factor.contribution < 0)).toBe(true);
  });
});
