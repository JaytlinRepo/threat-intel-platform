// Source-agreement helper contracts. Asserts the latest-claim-wins semantics
// and the supporting / contradicting / neutral split that the indicator
// panel's agreement bar depends on.

import { describe, it, expect } from "vitest";
import {
  computeSourceAgreement,
  formatSourceAgreementHeadline,
  sourceAgreementHasContradiction,
} from "@/lib/source-agreement";
import { makeEvidence, makeSource } from "./fixtures";

const sources = {
  greynoise: makeSource({ id: "greynoise", name: "GreyNoise", reliability: 0.94 }),
  mandiant: makeSource({ id: "mandiant", name: "Mandiant", reliability: 0.81 }),
  alienvault: makeSource({ id: "alienvault", name: "AlienVault OTX", reliability: 0.6 }),
  vt: makeSource({ id: "vt", name: "VirusTotal", reliability: 0.7 }),
  abuseipdb: makeSource({ id: "abuseipdb", name: "AbuseIPDB", reliability: 0.78 }),
  abusech: makeSource({ id: "abusech", name: "URLhaus (abuse.ch)", reliability: 0.72 }),
};

describe("computeSourceAgreement", () => {
  it("returns zeros for an indicator with no evidence", () => {
    const a = computeSourceAgreement("ind_1", [], sources);
    expect(a.total).toBe(0);
    expect(a.supporting).toBe(0);
    expect(a.contradicting).toBe(0);
    expect(a.neutral).toBe(0);
    expect(a.supportingNames).toEqual([]);
    expect(a.contradictingNames).toEqual([]);
    expect(a.neutralNames).toEqual([]);
  });

  it("counts distinct sources, not claims", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "greynoise", signal: "supporting" }),
      makeEvidence({ id: "e2", subjectId: "ind_1", sourceId: "greynoise", signal: "supporting" }),
      makeEvidence({ id: "e3", subjectId: "ind_1", sourceId: "mandiant", signal: "supporting" }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.total).toBe(2);
    expect(a.supporting).toBe(2);
  });

  it("splits by latest-claim signal direction per source", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "greynoise", signal: "supporting" }),
      makeEvidence({ id: "e2", subjectId: "ind_1", sourceId: "mandiant", signal: "contradicting" }),
      makeEvidence({ id: "e3", subjectId: "ind_1", sourceId: "alienvault", signal: "neutral" }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.total).toBe(3);
    expect(a.supporting).toBe(1);
    expect(a.contradicting).toBe(1);
    expect(a.neutral).toBe(1);
    expect(a.neutralNames).toEqual(["AlienVault OTX"]);
  });

  it("lists neutrals when no source asserts malicious", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "mandiant", signal: "contradicting" }),
      makeEvidence({ id: "e2", subjectId: "ind_1", sourceId: "greynoise", signal: "neutral" }),
      makeEvidence({ id: "e3", subjectId: "ind_1", sourceId: "alienvault", signal: "neutral" }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.supporting).toBe(0);
    expect(a.contradicting).toBe(1);
    expect(a.neutral).toBe(2);
    expect(a.contradictingNames).toEqual(["Mandiant"]);
    expect(a.neutralNames).toEqual(["GreyNoise", "AlienVault OTX"]);
  });

  it("uses the latest claim from each source when there's history", () => {
    // GreyNoise initially supported, then retracted to contradicting.
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        sourceId: "greynoise",
        signal: "supporting",
        assertedAt: "2026-05-01T00:00:00.000Z",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "ind_1",
        sourceId: "greynoise",
        signal: "contradicting",
        assertedAt: "2026-05-10T00:00:00.000Z",
      }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.supporting).toBe(0);
    expect(a.contradicting).toBe(1);
  });

  it("does not let neutral telemetry override a supporting reputation from the same vendor", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        sourceId: "greynoise",
        claimType: "reputation_assertion",
        signal: "supporting",
        assertedAt: "2026-06-05T11:01:37.000Z",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "ind_1",
        sourceId: "greynoise",
        claimType: "passive_dns",
        signal: "neutral",
        assertedAt: "2026-07-07T18:24:43.000Z",
      }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.supporting).toBe(1);
    expect(a.neutral).toBe(0);
  });

  it("returns supporting names sorted by reliability descending", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "ind_1", sourceId: "alienvault", signal: "supporting" }),
      makeEvidence({ id: "e2", subjectId: "ind_1", sourceId: "greynoise", signal: "supporting" }),
      makeEvidence({ id: "e3", subjectId: "ind_1", sourceId: "mandiant", signal: "supporting" }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.supportingNames).toEqual(["GreyNoise", "Mandiant", "AlienVault OTX"]);
  });

  it("ignores evidence for other indicators", () => {
    const evidence = [
      makeEvidence({ id: "e1", subjectId: "ind_other", sourceId: "greynoise", signal: "supporting" }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.total).toBe(0);
  });
});

describe("strength-aware source agreement", () => {
  it("reads a lone strong feed + weak minority VT as 'leaning', not consensus (the C2 case)", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        sourceId: "abusech",
        signal: "supporting",
        claimType: "malware_association",
        sourceConfidence: 0.75,
        claimValue: "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "ind_1",
        sourceId: "vt",
        signal: "supporting",
        claimType: "reputation_assertion",
        sourceConfidence: 0.53,
        claimValue: "VirusTotal: 10 malicious · 2 suspicious · 45 harmless (91 engines)",
      }),
      makeEvidence({
        id: "e3",
        subjectId: "ind_1",
        sourceId: "abuseipdb",
        signal: "contradicting",
        claimType: "reputation_assertion",
        sourceConfidence: 0.82,
        claimValue: "AbuseIPDB: 0% abuse confidence · no reports · HK",
      }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);

    // AbuseIPDB "0% / no reports" is absence-of-data → neutral in the strength view.
    expect(a.stances.find((s) => s.sourceId === "abuseipdb")?.direction).toBe("neutral");
    expect(a.benignWeight).toBe(0);
    // ThreatFox (0.72×0.75=0.54) is strong; VT minority (0.7×0.53=0.37) is weak.
    expect(a.strongMalicious).toBe(1);
    expect(a.lean).toBe("malicious");
    const headline = formatSourceAgreementHeadline(a);
    expect(headline).toMatch(/Leaning malicious/);
    expect(headline).toMatch(/Limited corroboration/);
    // No fake contradiction: nothing STRONG pushes back.
    expect(sourceAgreementHasContradiction(a)).toBe(false);
    // Legacy head-count is untouched — scoring-consensus still sees AbuseIPDB contradicting.
    expect(a.contradicting).toBe(1);
    expect(a.supporting).toBe(2);
  });

  it("calls out a strong two-source clean consensus", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        sourceId: "greynoise",
        signal: "contradicting",
        claimType: "greynoise_classification",
        sourceConfidence: 0.9,
        claimValue: "GreyNoise: benign",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "ind_1",
        sourceId: "vt",
        signal: "contradicting",
        claimType: "reputation_assertion",
        sourceConfidence: 0.9,
        claimValue: "VirusTotal: 0 malicious · 0 suspicious · 91 harmless (91 engines)",
      }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.lean).toBe("benign");
    expect(a.strongBenign).toBe(2);
    expect(formatSourceAgreementHeadline(a)).toMatch(/Strong clean consensus/);
  });

  it("flags a genuine contradiction only when strong sources oppose", () => {
    const evidence = [
      makeEvidence({
        id: "e1",
        subjectId: "ind_1",
        sourceId: "mandiant",
        signal: "supporting",
        claimType: "malware_association",
        sourceConfidence: 0.85,
        claimValue: "Mandiant: APT actor infrastructure",
      }),
      makeEvidence({
        id: "e2",
        subjectId: "ind_1",
        sourceId: "greynoise",
        signal: "contradicting",
        claimType: "greynoise_classification",
        sourceConfidence: 0.9,
        claimValue: "GreyNoise: benign",
      }),
    ];
    const a = computeSourceAgreement("ind_1", evidence, sources);
    expect(a.strongMalicious).toBe(1);
    expect(a.strongBenign).toBe(1);
    expect(a.lean).toBe("contested");
    expect(sourceAgreementHasContradiction(a)).toBe(true);
    expect(formatSourceAgreementHeadline(a)).toMatch(/Mixed signals/);
  });
});
