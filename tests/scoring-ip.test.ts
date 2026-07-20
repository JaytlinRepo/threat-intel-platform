import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import { withScoringParams } from "@/lib/scoring-params";
import {
  abuseipdbFailedBlockedBruteforce,
  getIpExternalEvidenceCoefficient,
  ipEvidenceCoefficient,
  ipReputationWeightMultiplier,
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
    // The assembler passes attributeCorroboration (which subsumes a curated
    // malware_association — see scoring.ts) rather than the curated flag alone.
    expect(
      ipReputationWeightMultiplier("ip", ev, "external", { attributeCorroboration: true })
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
    expect(ipEvidenceCoefficient("ip", "external", 6)).toBe(getIpExternalEvidenceCoefficient());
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

  it("does NOT let an OTX pulse carrying a community FP flag corroborate weak VT", () => {
    const otx = makeSource({
      id: "src_alienvault_otx",
      name: "AlienVault OTX",
      category: "open_source",
      reliability: 0.6,
      independentDimension: "otx_pulses",
    });
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.7" });
    const vtEv = makeEvidence({
      id: "ev_vt",
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceId: vt.id,
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
      chainOfCustody: vendorChain(vt.id),
    });
    const sources = { [vt.id]: vt, [otx.id]: otx };

    const withoutOtx = computeVerdict(indicator, [vtEv], sources, NOW, {
      scoringScope: "external",
    });
    // A neutral OTX row whose malware:/ATT&CK: markers WOULD trip attribution,
    // but it also carries the community false-positive marker → must NOT upgrade.
    const otxFpEv = makeEvidence({
      id: "ev_otx_fp",
      claimType: "reputation_assertion",
      signal: "neutral",
      sourceId: otx.id,
      sourceConfidence: 0.3,
      claimValue:
        "OTX: 3 community pulses · malware: Emotet · ATT&CK: T1071 · Emotet infra · community false-positive flags",
      chainOfCustody: vendorChain(otx.id),
    });
    const withOtxFp = computeVerdict(indicator, [vtEv, otxFpEv], sources, NOW, {
      scoringScope: "external",
    });

    // The FP-marked pulse must not lift the weak VT band the way a curated
    // attribution would (that path gives >1.5×). Score stays ≈ the VT-alone score.
    expect(withOtxFp.score).toBeLessThan(withoutOtx.score * 1.5);
  });

  it("DOES corroborate weak VT from an OTX pulse WITHOUT a community FP flag", () => {
    const otx = makeSource({
      id: "src_alienvault_otx",
      name: "AlienVault OTX",
      category: "open_source",
      reliability: 0.6,
      independentDimension: "otx_pulses",
    });
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.8" });
    const vtEv = makeEvidence({
      id: "ev_vt",
      claimType: "reputation_assertion",
      signal: "supporting",
      sourceId: vt.id,
      claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
      chainOfCustody: vendorChain(vt.id),
    });
    const sources = { [vt.id]: vt, [otx.id]: otx };
    const withoutOtx = computeVerdict(indicator, [vtEv], sources, NOW, {
      scoringScope: "external",
    });
    const otxEv = makeEvidence({
      id: "ev_otx",
      claimType: "reputation_assertion",
      signal: "neutral",
      sourceId: otx.id,
      sourceConfidence: 0.3,
      claimValue: "OTX: 3 community pulses · malware: Emotet · ATT&CK: T1071 · Emotet infra",
      chainOfCustody: vendorChain(otx.id),
    });
    const withOtx = computeVerdict(indicator, [vtEv, otxEv], sources, NOW, {
      scoringScope: "external",
    });

    // Same shape, no FP marker → the markers corroborate, lifting the weak VT band.
    expect(withOtx.score).toBeGreaterThan(withoutOtx.score * 1.5);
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

describe("abuseipdbFailedBlockedBruteforce", () => {
  it("matches a failed/blocked brute-force + scanning AbuseIPDB claim", () => {
    expect(
      abuseipdbFailedBlockedBruteforce(
        "AbuseIPDB: 100% abuse confidence · 210000 reports (90d) · NL · credential brute-force + port/host scanning — reported attempts failed/blocked"
      )
    ).toBe(true);
  });

  it("does not fire when a high-impact activity label is present", () => {
    // A failed *exploit attempt* is a different severity class — the dampener
    // must not treat it as low-impact-when-blocked.
    expect(
      abuseipdbFailedBlockedBruteforce(
        "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · exploit attempt + credential brute-force — reported attempts failed/blocked"
      )
    ).toBe(false);
  });

  it("does not fire without the failed-disposition phrase", () => {
    expect(
      abuseipdbFailedBlockedBruteforce(
        "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · credential brute-force"
      )
    ).toBe(false);
  });
});

describe("failed-disposition score dampener", () => {
  const otx = makeSource({
    id: "src_alienvault_otx",
    name: "AlienVault OTX",
    category: "open_source",
    reliability: 0.6,
    independentDimension: "otx_pulses",
  });
  const abuseCh = makeSource({
    id: "src_abuse_ch",
    name: "URLhaus (abuse.ch)",
    category: "open_source",
    reliability: 0.72,
    independentDimension: "urlhaus",
  });

  // Strong critical-band signal: VT strong band + maxed AbuseIPDB whose reports
  // are all blocked SSH brute-force / scanning (the 45.148.10.141 shape).
  function criticalFailedBruteforceEvidence() {
    return [
      makeEvidence({
        id: "ev_vt",
        sourceId: vt.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.7,
        claimValue: "VirusTotal: 14 malicious · 3 suspicious · 46 harmless (91 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse",
        sourceId: abuse.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue:
          "AbuseIPDB: 100% abuse confidence · 210000 reports (90d) · NL · credential brute-force + port/host scanning — reported attempts failed/blocked",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_greynoise",
        sourceId: greynoise.id,
        claimType: "greynoise_classification",
        signal: "supporting",
        sourceConfidence: 0.9,
        claimValue: "GreyNoise: malicious · scanner",
        chainOfCustody: vendorChain(greynoise.id),
      }),
    ];
  }

  it("dampens a maxed-but-blocked brute-force IP from critical to high", () => {
    const indicator = makeIndicator({ type: "ip", value: "45.148.10.141" });
    const evidence = criticalFailedBruteforceEvidence();
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };

    const withDampener = computeVerdict(indicator, evidence, sources, NOW, {
      scoringScope: "external",
    });
    const withoutDampener = withScoringParams({ dispositionFailedMultiplier: 1 }, () =>
      computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" })
    );

    // Undamped this IP is critical; the dampener drops it to high (never benign).
    expect(withoutDampener.score).toBeGreaterThanOrEqual(800);
    expect(withDampener.assembly.dispositionDampener).not.toBeNull();
    expect(withDampener.score).toBeGreaterThanOrEqual(500);
    expect(withDampener.score).toBeLessThan(800);
  });

  it("fires from derived report evidence when the reputation claim lacks the stamped phrase", () => {
    // Legacy-enrichment shape: the AbuseIPDB reputation claim predates disposition-
    // phrase stamping (no "reported attempts failed/blocked"), but the persisted
    // per-report claims still describe blocked SSH brute-force. The scorer must
    // re-derive the failed disposition the same way the UI panel does and dampen.
    const indicator = makeIndicator({ type: "ip", value: "45.148.10.141" });
    const evidence = [
      makeEvidence({
        id: "ev_vt",
        sourceId: vt.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.7,
        claimValue: "VirusTotal: 14 malicious · 3 suspicious · 46 harmless (91 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse_legacy",
        sourceId: abuse.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        // NOTE: no disposition phrase — the legacy drift case.
        claimValue: "AbuseIPDB: 100% abuse confidence · 210000 reports (90d) · NL",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_greynoise",
        sourceId: greynoise.id,
        claimType: "greynoise_classification",
        signal: "supporting",
        sourceConfidence: 0.9,
        claimValue: "GreyNoise: malicious · scanner",
        chainOfCustody: vendorChain(greynoise.id),
      }),
      makeEvidence({
        id: "ev_report_1",
        sourceId: abuse.id,
        claimType: "human_analyst_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue:
          "AbuseIPDB report: Brute-Force, SSH · reporter US — Failed password for root port 52344 ssh2",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_report_2",
        sourceId: abuse.id,
        claimType: "human_analyst_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue:
          "AbuseIPDB report: Brute-Force, SSH · reporter DE — Invalid user admin, sshd preauth disconnect",
        chainOfCustody: vendorChain(abuse.id),
      }),
    ];
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };

    const verdict = computeVerdict(indicator, evidence, sources, NOW, {
      scoringScope: "external",
    });
    expect(verdict.assembly.dispositionDampener).not.toBeNull();
    expect(verdict.score).toBeGreaterThanOrEqual(500);
    expect(verdict.score).toBeLessThan(800);
  });

  it("is not vetoed by an OTX honeypot brute-force pulse (same low-impact activity)", () => {
    const indicator = makeIndicator({ type: "ip", value: "45.148.10.141" });
    const evidence = [
      ...criticalFailedBruteforceEvidence(),
      makeEvidence({
        id: "ev_otx",
        sourceId: otx.id,
        claimType: "reputation_assertion",
        signal: "neutral",
        sourceConfidence: 0.5,
        claimValue:
          "OTX: 50 community pulses · malware: SSH Brute-Force · ATT&CK: T1110, T1595 · SSH Brute-Force Honeypot Live",
        chainOfCustody: vendorChain(otx.id),
      }),
    ];
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise, [otx.id]: otx };

    const verdict = computeVerdict(indicator, evidence, sources, NOW, {
      scoringScope: "external",
    });
    expect(verdict.assembly.dispositionDampener).not.toBeNull();
    expect(verdict.score).toBeLessThan(800);
  });

  it("is vetoed by a curated malware/C2 attribution naming the IP as real infra", () => {
    const indicator = makeIndicator({ type: "ip", value: "45.148.10.141" });
    const evidence = [
      ...criticalFailedBruteforceEvidence(),
      makeEvidence({
        id: "ev_tf",
        sourceId: abuseCh.id,
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 0.75,
        claimValue: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
        chainOfCustody: vendorChain(abuseCh.id),
      }),
    ];
    const sources = {
      [vt.id]: vt,
      [abuse.id]: abuse,
      [greynoise.id]: greynoise,
      [abuseCh.id]: abuseCh,
    };

    const verdict = computeVerdict(indicator, evidence, sources, NOW, {
      scoringScope: "external",
    });
    // Curated C2 attribution → dual-use infra, no dampener; stays critical.
    expect(verdict.assembly.dispositionDampener).toBeNull();
  });
});
