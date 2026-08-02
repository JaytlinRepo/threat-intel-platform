import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { computeVerdict, SCORE_FLOOR_HIGH } from "@/lib/scoring";
import {
  DEFAULT_SCORING_PARAMS,
  resetScoringParams,
  setScoringParams,
  withScoringParams,
} from "@/lib/scoring-params";

// Mechanism-test pin — decouples the dampener/Tor-ceiling TRANSFORM tests from the
// live calibration magnitude. The 1.7.0 params re-fit (checkpoint a) halved the IP
// coefficients, so the fixtures below — built to compose to a CRITICAL raw so the
// transform has something to pull DOWN — now top out at high via a floor, leaving
// the dampener/ceiling with no critical input to act on. These are UNIT tests of the
// transform, not of the calibration point, so they pin a regime where the evidence
// reaches critical again. (Coefficients here are illustrative pre-refit magnitudes,
// NOT a proposed calibration.) withScoringParams calls inside a test compose on top.
const MECH_PIN = {
  ipExternalCoefficient: 18,
  ipStrongVtMultiplier: 6,
  abuseipdb100Multiplier: 7,
} as const;
import {
  abuseipdbFailedBlockedBruteforce,
  abuseipdbFailedBlockedMidImpact,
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

  it("boosts supporting AbuseIPDB MAXIMAL (100%) reputation ungated (lone-maximal → flags)", () => {
    // Lone maximal is NOT cut by the corroboration gate — a single vendor at max
    // confidence is "investigate", not "ignore" (rubric 1.3.0 + oracle mal_strong).
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "AbuseIPDB: 100% abuse confidence · 182 reports (90d)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(4); // abuseipdb100Multiplier (was 7)
  });

  it("gates lone SUBMAXIMAL (75–99%) AbuseIPDB reputation to the lone-vendor multiplier", () => {
    // 87% is strong-but-not-maxed and uncorroborated → gated to loneStrongVendorMultiplier
    // (a lead, not a verdict — preserves "the 62"). Was a flat strong multiplier pre-gate.
    const ev = makeEvidence({
      claimType: "reputation_assertion",
      signal: "supporting",
      claimValue: "AbuseIPDB: 87% abuse confidence · 42 reports (90d)",
    });
    expect(ipReputationWeightMultiplier("ip", ev, "external")).toBe(1); // loneStrongVendorMultiplier
  });

  it("leaves weak-band minority VT unboosted when uncorroborated", () => {
    // 10/91 malicious → ratio 0.13 < 0.15 (weak band). Alone this could be noise/FP.
    // Uncorroborated partial lift regresses calibration — stay at 1.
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
    ).toBe(1.5); // ipStrongVtMultiplier (retuned from 6)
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
    expect(verdict.assembly.maliciousEvidenceFloor).toBeNull();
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

    // Markers corroborate → VT contribution is lifted from the lone-vendor baseline
    // (multiplier 1) to the STRONG multiplier. Assert against the param itself rather
    // than a magic number, so the post-1.7.0 retune (ipStrongVtMultiplier 6→1.5) can't
    // silently collide with a hard-coded boundary.
    expect(withOtx.score).toBeGreaterThan(withoutOtx.score);
    const vtAlone = withoutOtx.decomposition.find((f) => f.sourceId === vt.id)?.contribution ?? 0;
    const vtCorroborated =
      withOtx.decomposition.find((f) => f.sourceId === vt.id)?.contribution ?? 0;
    expect(vtCorroborated).toBeGreaterThan(vtAlone);
    expect(vtCorroborated).toBeCloseTo(vtAlone * DEFAULT_SCORING_PARAMS.ipStrongVtMultiplier, 4);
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

describe("abuseipdbFailedBlockedMidImpact", () => {
  it("fires on a failed/blocked web-app / exploit claim", () => {
    expect(
      abuseipdbFailedBlockedMidImpact(
        "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · web-app attack + exploit attempt — reported attempts failed/blocked"
      )
    ).toBe(true);
  });

  it("fires on failed exploit attempt mixed with brute-force (the mid tier)", () => {
    // The brute-force predicate bails on this shape; the mid predicate catches it.
    const claim =
      "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · exploit attempt + credential brute-force — reported attempts failed/blocked";
    expect(abuseipdbFailedBlockedBruteforce(claim)).toBe(false);
    expect(abuseipdbFailedBlockedMidImpact(claim)).toBe(true);
  });

  it("does not fire on pure brute-force (that's the low-impact tier)", () => {
    expect(
      abuseipdbFailedBlockedMidImpact(
        "AbuseIPDB: 100% abuse confidence · 210000 reports (90d) · NL · credential brute-force + port/host scanning — reported attempts failed/blocked"
      )
    ).toBe(false);
  });

  it("does not fire when a severe label (C2 / DoS / malware) is present", () => {
    expect(
      abuseipdbFailedBlockedMidImpact(
        "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · web-app attack + malware / C2 — reported attempts failed/blocked"
      )
    ).toBe(false);
  });

  it("does not fire without the failed-disposition phrase", () => {
    expect(
      abuseipdbFailedBlockedMidImpact(
        "AbuseIPDB: 100% abuse confidence · 500 reports (90d) · web-app attack"
      )
    ).toBe(false);
  });
});

describe("failed-disposition score dampener", () => {
  // Pin the critical-reaching regime for the whole block (see MECH_PIN). The veto
  // test (curated C2 → dampener null) is magnitude-independent and still holds.
  beforeAll(() => setScoringParams(MECH_PIN));
  afterAll(() => resetScoringParams());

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

  // MID-impact tier — a failed/blocked WEB-APP / EXPLOIT IP (the 107.189.30.69
  // shape). Dampens milder than brute-force (0.75× vs 0.5×, floor 500 vs 200):
  // pulled off the critical ceiling into high, but higher than a bounced login.
  function criticalFailedWebAppEvidence() {
    return [
      makeEvidence({
        id: "ev_vt",
        sourceId: vt.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.7,
        claimValue: "VirusTotal: 20 malicious · 2 suspicious · 40 harmless (91 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse",
        sourceId: abuse.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue:
          "AbuseIPDB: 100% abuse confidence · 5000 reports (90d) · US · web-app attack + exploit attempt — reported attempts failed/blocked",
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

  it("dampens a maxed-but-blocked web-app/exploit IP from critical to high (milder tier)", () => {
    const indicator = makeIndicator({ type: "ip", value: "107.189.30.69" });
    const evidence = criticalFailedWebAppEvidence();
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };

    // This fixture's VT is stronger (20 malicious vs the brute fixture's 14), so at
    // the describe-level MECH_PIN coefficient its uncapped raw sits high enough that
    // the MILDER 0.75× dampener (vs brute's 0.5×) can't pull it under 800. Lower the
    // external coefficient just for this case so the raw lands in the band where the
    // transform is observable — the point here is the 0.75× tier drops critical→high,
    // not the exact magnitude (that's the calibration corpus's job, not this unit).
    const WEB_PIN = { ipExternalCoefficient: 16 } as const;
    const withDampener = withScoringParams(WEB_PIN, () =>
      computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" })
    );
    const withoutDampener = withScoringParams(
      { ...WEB_PIN, dispositionFailedMidMultiplier: 1 },
      () => computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" })
    );

    // Undamped this IP is critical; the milder dampener drops it to high.
    expect(withoutDampener.score).toBeGreaterThanOrEqual(800);
    expect(withDampener.assembly.dispositionDampener).not.toBeNull();
    expect(withDampener.score).toBeGreaterThanOrEqual(500);
    expect(withDampener.score).toBeLessThan(800);
  });

  it("dampens web-app/exploit MILDER than pure brute-force at the same raw", () => {
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };
    const webAppVerdict = computeVerdict(
      makeIndicator({ type: "ip", value: "107.189.30.69" }),
      criticalFailedWebAppEvidence(),
      sources,
      NOW,
      { scoringScope: "external" }
    );
    const bruteVerdict = computeVerdict(
      makeIndicator({ type: "ip", value: "45.148.10.141" }),
      criticalFailedBruteforceEvidence(),
      sources,
      NOW,
      { scoringScope: "external" }
    );
    // Both dampen off critical, but the mid tier retains more severity.
    expect(webAppVerdict.assembly.dispositionDampener).not.toBeNull();
    expect(bruteVerdict.assembly.dispositionDampener).not.toBeNull();
    expect(webAppVerdict.score).toBeGreaterThan(bruteVerdict.score);
  });
});

describe("Tor-exit ceiling", () => {
  // Pin the critical-reaching regime for the whole block (see MECH_PIN). The non-Tor
  // and curated-C2 cases assert torExitCeiling null, which is magnitude-independent.
  beforeAll(() => setScoringParams(MECH_PIN));
  afterAll(() => resetScoringParams());

  // Strongly-malicious reputation with a Tor-exit marker but NO curated dedicated-
  // malice verdict — the 107.189.30.69 / shared-exit shape. The AbuseIPDB network-
  // telemetry claim carries the "Tor exit" marker (from data.isTor) that the scorer
  // keys off; there is no failed-disposition phrase, so the dampener doesn't fire.
  function torExitReputationEvidence() {
    return [
      makeEvidence({
        id: "ev_vt",
        sourceId: vt.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 0.85,
        claimValue: "VirusTotal: 22 malicious · 2 suspicious · 40 harmless (91 engines)",
        chainOfCustody: vendorChain(vt.id),
      }),
      makeEvidence({
        id: "ev_abuse",
        sourceId: abuse.id,
        claimType: "reputation_assertion",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue: "AbuseIPDB: 100% abuse confidence · 9000 reports (90d) · NL",
        chainOfCustody: vendorChain(abuse.id),
      }),
      makeEvidence({
        id: "ev_abuse_net",
        sourceId: abuse.id,
        claimType: "network_telemetry",
        signal: "neutral",
        sourceConfidence: 0.85,
        claimValue:
          "AbuseIPDB network: NL · Data Center/Web Hosting/Transit · Tor exit · categories: Web App Attack (58)",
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

  it("caps a heavily-abused Tor exit off the maxed critical band into high", () => {
    const indicator = makeIndicator({ type: "ip", value: "107.189.30.69" });
    const evidence = torExitReputationEvidence();
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };

    const withCeiling = computeVerdict(indicator, evidence, sources, NOW, {
      scoringScope: "external",
    });
    // Lifting the ceiling to the clamp max is a no-op — reveals the un-capped reading.
    const withoutCeiling = withScoringParams({ torExitCeiling: 1000 }, () =>
      computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" })
    );

    expect(withoutCeiling.score).toBeGreaterThanOrEqual(800);
    expect(withCeiling.assembly.torExitCeiling).not.toBeNull();
    // Capped off the maxed critical band into HIGH. The ceiling now resolves
    // within-band (busier exit → nearer the cap) instead of snapping to the bare
    // 780 constant, so assert the band + cap edge, not the exact edge value.
    expect(withCeiling.score).toBeGreaterThanOrEqual(SCORE_FLOOR_HIGH);
    expect(withCeiling.score).toBeLessThanOrEqual(780);
  });

  it("does NOT cap a Tor exit that a curated feed confirms as dedicated C2 infra", () => {
    const abuseCh = makeSource({
      id: "src_abuse_ch",
      name: "URLhaus (abuse.ch)",
      category: "open_source",
      reliability: 0.72,
      independentDimension: "urlhaus",
    });
    const indicator = makeIndicator({ type: "ip", value: "185.220.101.42" });
    const evidence = [
      ...torExitReputationEvidence(),
      makeEvidence({
        id: "ev_tf",
        sourceId: abuseCh.id,
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
        claimValue: "ThreatFox: botnet_cc · APT29 Cobalt Strike (confidence 100%)",
        chainOfCustody: vendorChain(abuseCh.id),
      }),
    ];
    const sources = {
      [vt.id]: vt,
      [abuse.id]: abuse,
      [greynoise.id]: greynoise,
      [abuseCh.id]: abuseCh,
    };

    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" });
    // A hard dedicated-malice verdict lifts the ceiling — a real APT29 relay stays critical.
    expect(verdict.assembly.torExitCeiling).toBeNull();
    expect(verdict.score).toBeGreaterThanOrEqual(800);
  });

  it("leaves a non-Tor IP with the same reputation uncapped", () => {
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.200" });
    const evidence = torExitReputationEvidence().filter(
      (ev) => ev.claimType !== "network_telemetry"
    );
    const sources = { [vt.id]: vt, [abuse.id]: abuse, [greynoise.id]: greynoise };
    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.assembly.torExitCeiling).toBeNull();
  });

  it("does not treat absence-from-Tor-list claims as Tor exits", () => {
    const indicator = makeIndicator({ type: "ip", value: "203.0.113.201" });
    const evidence = [
      ...torExitReputationEvidence().filter((ev) => ev.claimType !== "network_telemetry"),
      makeEvidence({
        id: "ev_tor_absent",
        subjectId: "ind_1",
        sourceId: "src_tor_exit",
        claimType: "corpus_membership",
        claimValue: "Not present in Tor Project exit list as of 2026-07-21 (1000 exits).",
        signal: "neutral",
        sourceConfidence: 0.95,
      }),
    ];
    const sources = {
      [vt.id]: vt,
      [abuse.id]: abuse,
      [greynoise.id]: greynoise,
      src_tor_exit: makeSource({ id: "src_tor_exit", name: "Tor exit list" }),
    };
    const verdict = computeVerdict(indicator, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.assembly.torExitCeiling).toBeNull();
  });
});
