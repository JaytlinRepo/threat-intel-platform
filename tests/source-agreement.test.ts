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

describe("formatSourceAgreementHeadline", () => {
  it("describes clean consensus without saying sources disagree", () => {
    expect(
      formatSourceAgreementHeadline({
        total: 2,
        supporting: 0,
        contradicting: 2,
        neutral: 0,
        supportingNames: [],
        contradictingNames: ["AbuseIPDB", "VirusTotal"],
        neutralNames: [],
      })
    ).toBe("2 of 2 sources say not malicious");
    expect(
      sourceAgreementHasContradiction({
        total: 2,
        supporting: 0,
        contradicting: 2,
        neutral: 0,
        supportingNames: [],
        contradictingNames: ["AbuseIPDB", "VirusTotal"],
        neutralNames: [],
      })
    ).toBe(false);
  });

  it("names a true malicious vs clean split as contradiction-ready copy", () => {
    expect(
      formatSourceAgreementHeadline({
        total: 3,
        supporting: 2,
        contradicting: 1,
        neutral: 0,
        supportingNames: ["Mandiant", "VirusTotal"],
        contradictingNames: ["GreyNoise"],
        neutralNames: [],
      })
    ).toBe("2 of 3 sources flag malicious · 1 say not malicious");
  });
});
