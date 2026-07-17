import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import { withScoringParams } from "@/lib/scoring-params";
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

  it("boosts supporting AbuseIPDB high-confidence reputation", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "AbuseIPDB: 100% abuse confidence · 182 reports (90d)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(7); // retuned from 5
  });

  it("boosts supporting AbuseIPDB high-confidence reputation below certainty", () => {
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "AbuseIPDB: 87% abuse confidence · 42 reports (90d)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(5); // retuned from 3.75
  });

  it("leaves weak-band minority VT unboosted when uncorroborated", () => {
    // 10/91 malicious → ratio 0.13 < 0.15 (weak band). Alone this could be noise/FP.
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(1);
  });

  it("promotes weak-band minority VT to strong when a curated feed corroborates", () => {
    // Same 10/91 VT, but an independent curated feed (ThreatFox botnet_cc) names
    // this IP an active C2 → the minority detection is corroborated, not noise.
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
    });
    expect(
      ipReputationWeightMultiplier("ip", ev, "external", { curatedMalwareAttribution: true })
    ).toBe(6); // ipStrongVtMultiplier
  });
});

describe("unanimous malicious agreement boost", () => {
  const abuseCh = makeSource({
    id: "src_abuse_ch",
    name: "URLhaus (abuse.ch)",
    category: "open_source",
    reliability: 0.72,
  });
  const indicator = makeIndicator({ type: "ip", value: "203.0.113.77" });
  const twoMalicious = [
    makeEvidence({
      id: "m1",
      sourceId: abuseCh.id,
      claimType: "malware_association",
      signal: "supporting",
      sourceConfidence: 0.75,
      claimValue: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
      chainOfCustody: vendorChain(abuseCh.id),
    }),
    makeEvidence({
      id: "m2",
      sourceId: vt.id,
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceConfidence: 0.53,
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
      chainOfCustody: vendorChain(vt.id),
    }),
  ];
  const sources = { [abuseCh.id]: abuseCh, [vt.id]: vt, [greynoise.id]: greynoise };

  it("boosts when ≥2 sources agree malicious and none contradict", () => {
    const boosted = withScoringParams({ unanimousMaliciousAgreementBoost: 30 }, () =>
      computeVerdict(indicator, twoMalicious, sources, NOW, { scoringScope: "external" })
    );
    const off = withScoringParams({ unanimousMaliciousAgreementBoost: 0 }, () =>
      computeVerdict(indicator, twoMalicious, sources, NOW, { scoringScope: "external" })
    );
    expect(boosted.assembly.unanimousMaliciousBonus).toBe(30);
    expect(boosted.score - off.score).toBe(30);
  });

  it("does not boost when any source contradicts", () => {
    const withContradiction = [
      ...twoMalicious,
      makeEvidence({
        id: "c1",
        sourceId: greynoise.id,
        claimType: "greynoise_classification",
        signal: "contradicting",
        sourceConfidence: 0.9,
        claimValue: "GreyNoise: benign",
        chainOfCustody: vendorChain(greynoise.id),
      }),
    ];
    const verdict = withScoringParams({ unanimousMaliciousAgreementBoost: 30 }, () =>
      computeVerdict(indicator, withContradiction, sources, NOW, { scoringScope: "external" })
    );
    expect(verdict.assembly.unanimousMaliciousBonus).toBe(0);
  });

  it("does not boost a single malicious source (one source is not agreement)", () => {
    const verdict = withScoringParams({ unanimousMaliciousAgreementBoost: 30 }, () =>
      computeVerdict(indicator, [twoMalicious[0]], sources, NOW, { scoringScope: "external" })
    );
    expect(verdict.assembly.unanimousMaliciousBonus).toBe(0);
  });
});

describe("ipEvidenceCoefficient", () => {
  it("uses a reputation-first coefficient for external IP scoring", () => {
    expect(ipEvidenceCoefficient("ip", "external", 6)).toBe(IP_EXTERNAL_EVIDENCE_COEFFICIENT);
    expect(ipEvidenceCoefficient("domain", "external", 6)).toBe(6);
  });
});

describe("clean multi-vendor IP scoring", () => {
  it("stays at 0 when vendors report clean consensus", () => {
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

    expect(verdict.score).toBe(0);
    expect(verdict.assembly.evidenceDelta).toBe(0);
    expect(verdict.assembly.hashVendorConsensusBonus).toBe(0);
    expect(verdict.decomposition.every((factor) => factor.contribution < 0)).toBe(true);
  });

  it("lifts a minority-VT IP when a curated feed corroborates it as an active C2", () => {
    const abuseCh = makeSource({
      id: "src_abuse_ch",
      name: "URLhaus (abuse.ch)",
      category: "open_source",
      reliability: 0.72,
      independentDimension: "urlhaus",
    });
    const indicator = makeIndicator({ type: "ip", value: "203.91.75.89" });
    const vtEv = makeEvidence({
      id: "ev_vt",
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceId: vt.id,
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
      chainOfCustody: vendorChain(vt.id),
    });
    const sources = { [vt.id]: vt, [abuseCh.id]: abuseCh };

    // VT minority alone (weak band).
    const withoutAttribution = computeVerdict(indicator, [vtEv], sources, NOW, {
      scoringScope: "external",
    });
    // Same VT + a curated ThreatFox C2 attribution corroborating it.
    const malwareEv = makeEvidence({
      id: "ev_tf",
      claimType: "malware_association",
      signal: "supporting",
      sourceId: abuseCh.id,
      sourceConfidence: 0.75,
      claimValue: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
      chainOfCustody: vendorChain(abuseCh.id),
    });
    const withAttribution = computeVerdict(indicator, [vtEv, malwareEv], sources, NOW, {
      scoringScope: "external",
    });

    expect(withAttribution.score).toBeGreaterThan(withoutAttribution.score * 1.5);
  });

  it("scores 100% AbuseIPDB consensus in the medium band", () => {
    const indicator = makeIndicator({ type: "ip", value: "195.96.139.9" });
    const evidence = [
      makeEvidence({
        id: "ev_abuse",
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceId: abuse.id,
        sourceConfidence: 1,
        claimValue: "AbuseIPDB: 100% abuse confidence · 182 reports (90d) · GB",
        observedAt: NOW.toISOString(),
        assertedAt: NOW.toISOString(),
        chainOfCustody: vendorChain(abuse.id),
      }),
    ];
    const verdict = computeVerdict(indicator, evidence, { [abuse.id]: abuse }, NOW, {
      scoringScope: "external",
    });
    expect(verdict.score).toBeGreaterThanOrEqual(200);
  });
});
