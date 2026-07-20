import { describe, expect, it } from "vitest";
import { computeVerdict } from "@/lib/scoring";
import { describeVerdictConfidence } from "@/lib/verdict-confidence-explain";
import { DEFAULT_SCORING_PARAMS } from "@/lib/scoring-params";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const CEILING = DEFAULT_SCORING_PARAMS.knownInfraCeiling;

// Soft external chatter (community reputation / analyst notes) heavy enough that
// the raw score would land well above the known-infra ceiling if uncapped.
const softChatter = () => [
  makeEvidence({
    id: "e_rep_a",
    sourceId: "src_a",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 1,
  }),
  makeEvidence({
    id: "e_rep_b",
    sourceId: "src_b",
    claimType: "reputation_assertion",
    signal: "supporting",
    sourceConfidence: 1,
  }),
  makeEvidence({
    id: "e_note_c",
    sourceId: "src_c",
    claimType: "human_analyst_assertion",
    signal: "supporting",
    sourceConfidence: 1,
  }),
];

const softSources = {
  src_a: makeSource({ id: "src_a", reliability: 1.0, independentDimension: "dim_a" }),
  src_b: makeSource({ id: "src_b", reliability: 1.0, independentDimension: "dim_b" }),
  src_c: makeSource({ id: "src_c", reliability: 1.0, independentDimension: "dim_c" }),
};

describe("Role 2 — known-infrastructure ceiling", () => {
  it("caps a public resolver IP to the known-infra ceiling on soft external chatter", () => {
    const ind = makeIndicator({ type: "ip", value: "1.1.1.1" });
    const v = computeVerdict(ind, softChatter(), softSources, NOW);
    expect(v.assembly.knownInfraCeiling).not.toBeNull();
    expect(v.score).toBeLessThanOrEqual(CEILING);
    // Identity of the infra is decisive → completeness reads full, confidence high.
    expect(v.completeness).toBe(1);
  });

  it("caps a captive-portal check host (domain) the same way", () => {
    const ind = makeIndicator({ type: "domain", value: "captive.apple.com" });
    const v = computeVerdict(ind, softChatter(), softSources, NOW);
    expect(v.assembly.knownInfraCeiling).not.toBeNull();
    expect(v.score).toBeLessThanOrEqual(CEILING);
  });

  it("does NOT cap when a hard curated malware/C2 attribution names the infra", () => {
    const sources = {
      ...softSources,
      src_curated: makeSource({
        id: "src_curated",
        reliability: 0.9,
        independentDimension: "dim_curated",
      }),
    };
    const evidence = [
      ...softChatter(),
      makeEvidence({
        id: "e_malware",
        sourceId: "src_curated",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 1,
      }),
    ];
    const ind = makeIndicator({ type: "ip", value: "1.1.1.1" });
    const v = computeVerdict(ind, evidence, sources, NOW);
    expect(v.assembly.knownInfraCeiling).toBeNull();
    expect(v.score).toBeGreaterThan(CEILING);
  });

  it("still caps when curated malware attribution is low-confidence (soft FP)", () => {
    // reliability ≥ 0.7 makes curatedMalwareAttribution true for VT corroboration,
    // but sourceConfidence 0.5 is below the authoritative floor bar (0.9) — must
    // NOT lift the known-infra ceiling.
    const sources = {
      ...softSources,
      src_curated: makeSource({
        id: "src_curated",
        reliability: 0.72,
        independentDimension: "dim_curated",
      }),
    };
    const evidence = [
      ...softChatter(),
      makeEvidence({
        id: "e_soft_malware",
        sourceId: "src_curated",
        claimType: "malware_association",
        signal: "supporting",
        sourceConfidence: 0.5,
      }),
    ];
    const ind = makeIndicator({ type: "ip", value: "1.1.1.1" });
    const v = computeVerdict(ind, evidence, sources, NOW);
    expect(v.assembly.knownInfraCeiling).not.toBeNull();
    expect(v.score).toBeLessThanOrEqual(CEILING);
  });

  it("does NOT cap when tenant telemetry supports threat (full scope)", () => {
    const ind = makeIndicator({ type: "ip", value: "1.1.1.1", internalObservation: true });
    const v = computeVerdict(ind, softChatter(), softSources, NOW, { scoringScope: "full" });
    expect(v.assembly.knownInfraCeiling).toBeNull();
    expect(v.score).toBeGreaterThan(CEILING);
  });

  it("explains the capped score as confident known-infrastructure, not thin data", () => {
    const ind = makeIndicator({ type: "ip", value: "8.8.8.8" });
    const v = computeVerdict(ind, softChatter(), softSources, NOW);
    const text = describeVerdictConfidence(v);
    expect(text).toMatch(/known shared infrastructure/i);
    expect(text).toMatch(/known-infrastructure identity/i);
    expect(text).not.toMatch(/\d+% of expected sources present/i);
  });
});
