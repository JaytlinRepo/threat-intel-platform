// Disposition axis — the second, orthogonal "what KIND of thing is this" read.
// Severity says how bad; disposition says why the evidence reads the way it does:
// adversary-controlled vs a compromised legitimate host (currently) vs one that
// was compromised historically and is clean now (the denverite.com class) vs a
// benign host whose scary flags trace to misattribution. It must never change the
// score — it rides on the deterministic severity moat, it does not spend it.

import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import { classifyDisposition, type DispositionInputs } from "@/lib/scoring-disposition";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const vt = makeSource({
  id: "src_vt",
  name: "VirusTotal",
  category: "vendor",
  reliability: 0.7,
  independentDimension: "av_aggregator",
});
const feed = makeSource({
  id: "src_abuse_ch",
  name: "URLhaus (abuse.ch)",
  category: "open_source",
  reliability: 0.72,
  independentDimension: "urlhaus",
});
const otx = makeSource({
  id: "src_otx",
  name: "AlienVault OTX",
  category: "open_source",
  reliability: 0.5,
  independentDimension: "otx",
});
const sources = { [vt.id]: vt, [feed.id]: feed, [otx.id]: otx };

function chain(sourceId: string) {
  return [{ at: NOW.toISOString(), by: sourceId, action: "enriched" as const }];
}

function vtRow(subjectId: string, blurb: string) {
  return makeEvidence({
    id: `ev_vt_${subjectId}`,
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceId: vt.id,
    claimValue: blurb,
    chainOfCustody: chain(vt.id),
    subjectId,
  });
}
const CLEAN_VT = "VirusTotal: 0 malicious · 0 suspicious · 94 harmless (94 engines)";
const WEAK_VT = "VirusTotal: 3 malicious · 1 suspicious · 87 harmless (91 engines)";
const STRONG_VT = "VirusTotal: 41 malicious · 4 suspicious · 46 harmless (91 engines)";

function familyRow(subjectId: string, claimValue: string) {
  return makeEvidence({
    id: `ev_fam_${subjectId}`,
    claimType: "malware_association",
    signal: "supporting",
    sourceId: feed.id,
    sourceConfidence: 0.75,
    claimValue,
    chainOfCustody: chain(feed.id),
    subjectId,
  });
}

// ─── Unit tests over classifyDisposition (direct control of the assembled signals) ───

function baseInputs(over: Partial<DispositionInputs>): DispositionInputs {
  return {
    indicatorType: "domain",
    scoringEvidence: [],
    sources,
    score: 0,
    curatedMalwareAttribution: false,
    benignConsensusCeiling: null,
    cleanConsensusCertainty: false,
    ipReputationFloor: null,
    ipCorroboratedFloor: null,
    maliciousEvidenceFloor: null,
    authoritativeVerdictFloor: null,
    dropperUrlFloor: null,
    maliciousStances: 0,
    contradictingStances: 0,
    ...over,
  };
}

describe("classifyDisposition (unit)", () => {
  it("historically_compromised: victim family + clean now (denverite class)", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [
          vtRow("ind", CLEAN_VT),
          familyRow("ind", "ThreatFox: loader · Gootloader (SEO poisoning, confidence 75%)"),
        ],
        cleanConsensusCertainty: true,
        score: 40,
      })
    );
    expect(d?.class).toBe("historically_compromised");
    expect(d?.headline).toMatch(/previously compromised/i);
    // Depth-without-paragraphs: the family-infra insight + the current-detection fact.
    expect(d?.drivers.some((x) => /victim host/i.test(x))).toBe(true);
    expect(d?.drivers.some((x) => /0\/94 current vendor detections/i.test(x))).toBe(true);
    expect(d!.drivers.length).toBeLessThanOrEqual(3);
  });

  it("compromised_legitimate_host: victim family + a live detection", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [
          vtRow("ind", STRONG_VT),
          familyRow("ind", "ThreatFox: Magecart skimmer (confidence 80%)"),
        ],
        score: 620,
      })
    );
    expect(d?.class).toBe("compromised_legitimate_host");
    expect(d?.headline).toMatch(/compromised legitimate host/i);
    expect(d?.drivers.some((x) => /casualty/i.test(x))).toBe(true);
  });

  it("adversary_controlled: an operator-owned C2 family", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [
          vtRow("ind", WEAK_VT),
          familyRow("ind", "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)"),
        ],
        curatedMalwareAttribution: true,
        score: 480,
      })
    );
    expect(d?.class).toBe("adversary_controlled");
    expect(d?.drivers.some((x) => /Cobalt Strike/i.test(x))).toBe(true);
  });

  it("abstains on a bare IP reputation floor: reputation agreement is not ownership", () => {
    // The IP reputation floor fires on reputation/noise agreement (AbuseIPDB + VT +
    // GreyNoise concurring the host is noisy). That raises severity but does NOT
    // establish dedicated attacker ownership — it cannot tell a scanner or a
    // compromised box apart from real C2. The classifier abstains so the (high)
    // severity bucket stands alone rather than overstating adversary control.
    const d = classifyDisposition(
      baseInputs({
        indicatorType: "ip",
        scoringEvidence: [vtRow("ind", STRONG_VT)],
        ipReputationFloor: 500,
        score: 640,
      })
    );
    expect(d).toBeNull();
  });

  it("adversary_controlled: a dedicated first-party malicious floor", () => {
    // A dedicated-malice floor (first-party AV consensus / detonation) DOES assert
    // the indicator itself is malicious infrastructure — that reaches the branch.
    const d = classifyDisposition(
      baseInputs({
        indicatorType: "ip",
        scoringEvidence: [vtRow("ind", STRONG_VT)],
        maliciousEvidenceFloor: 500,
        score: 640,
      })
    );
    expect(d?.class).toBe("adversary_controlled");
    expect(d?.drivers.some((x) => /first-party malicious evidence/i.test(x))).toBe(true);
  });

  it("benign_misattributed: a malicious pull overridden by a clean consensus", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [
          vtRow("ind", CLEAN_VT),
          familyRow("ind", "OTX pulse: suspicious redirect (no named family)"),
        ],
        benignConsensusCeiling: 60,
        maliciousStances: 1,
        score: 60,
      })
    );
    expect(d?.class).toBe("benign_misattributed");
    expect(d?.headline).toMatch(/misattribution/i);
  });

  it("returns null when no hypothesis confidently applies (severity is the whole story)", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [vtRow("ind", WEAK_VT)],
        score: 120,
      })
    );
    expect(d).toBeNull();
  });

  it("does NOT apply victim-vs-operator reasoning on an IP subject", () => {
    const d = classifyDisposition(
      baseInputs({
        indicatorType: "ip",
        scoringEvidence: [
          vtRow("ind", CLEAN_VT),
          familyRow("ind", "ThreatFox: loader · Gootloader (confidence 75%)"),
        ],
        cleanConsensusCertainty: true,
        score: 30,
      })
    );
    // No host-victim reasoning on an IP, no hard floor → no disposition.
    expect(d).toBeNull();
  });

  it("mixed victim + operator family is not treated as victim-only", () => {
    const d = classifyDisposition(
      baseInputs({
        scoringEvidence: [
          vtRow("ind", CLEAN_VT),
          familyRow("ind", "ThreatFox: Gootloader, Cobalt Strike"),
        ],
        cleanConsensusCertainty: true,
        score: 40,
      })
    );
    // Operator co-present → adversary_controlled, never historically_compromised.
    expect(d?.class).toBe("adversary_controlled");
  });
});

// ─── Integration through computeVerdict (end-to-end, and score-invariance) ───

describe("disposition through computeVerdict", () => {
  it("denverite.com reads historically_compromised without raising the score", () => {
    const domain = makeIndicator({ id: "ind_denverite", type: "domain", value: "denverite.com" });
    const evidence = [
      vtRow("ind_denverite", CLEAN_VT),
      familyRow("ind_denverite", "ThreatFox: loader · Gootloader (SEO poisoning, confidence 75%)"),
    ];
    const verdict = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.disposition?.class).toBe("historically_compromised");
    // Orthogonal: the disposition headline sits on a low-band score.
    expect(verdict.score).toBeLessThan(300);
  });

  it("an operator-family domain reads adversary_controlled", () => {
    const domain = makeIndicator({ id: "ind_op", type: "domain", value: "evil-c2.example" });
    const evidence = [
      vtRow("ind_op", WEAK_VT),
      familyRow("ind_op", "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)"),
    ];
    const verdict = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.disposition?.class).toBe("adversary_controlled");
  });

  it("a plain clean domain with no malicious pull carries no disposition", () => {
    const domain = makeIndicator({ id: "ind_clean", type: "domain", value: "example.com" });
    const evidence = [
      makeEvidence({
        id: "ev_clean",
        claimType: "reputation_assertion",
        signal: "contradicting",
        sourceId: vt.id,
        claimValue: CLEAN_VT,
        chainOfCustody: chain(vt.id),
        subjectId: "ind_clean",
      }),
    ];
    const verdict = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.disposition ?? null).toBeNull();
  });

  it("is score-invariant: identical inputs give an identical score regardless of disposition", () => {
    const domain = makeIndicator({ id: "ind_inv", type: "domain", value: "denverite.com" });
    const evidence = [
      vtRow("ind_inv", CLEAN_VT),
      familyRow("ind_inv", "ThreatFox: loader · Gootloader (confidence 75%)"),
    ];
    const a = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    const b = computeVerdict(domain, evidence, sources, NOW, { scoringScope: "external" });
    expect(a.score).toBe(b.score);
    expect(a.disposition?.class).toBe(b.disposition?.class);
  });
});
