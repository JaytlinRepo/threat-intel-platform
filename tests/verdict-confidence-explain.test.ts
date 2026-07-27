import { describe, expect, it } from "vitest";
import { describeVerdictConfidence } from "@/lib/verdict-confidence-explain";
import { computeVerdictAsOf, scoreConfidencePct } from "@/lib/scoring";
import type { Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const RECENT = "2026-05-14T00:00:00.000Z";
const sources: Record<string, Source> = {
  src_vt: makeSource({ id: "src_vt", category: "vendor", reliability: 0.7 }),
  src_otx: makeSource({ id: "src_otx", category: "open_source", reliability: 0.55 }),
  src_abuse: makeSource({ id: "src_abuse", category: "vendor", reliability: 0.78 }),
};

describe("describeVerdictConfidence", () => {
  it("always states the real drivers and that activity type does not matter", () => {
    const ind = makeIndicator({ type: "ip", value: "203.0.113.9" });
    const verdict = computeVerdictAsOf(
      ind,
      [makeEvidence({ sourceId: "src_abuse", observedAt: RECENT, assertedAt: RECENT })],
      sources,
      NOW,
      { scoringScope: "external" }
    );
    const text = describeVerdictConfidence(verdict);
    expect(text).toMatch(/Confidence is \*\*\d+%\*\*/);
    expect(text).toMatch(/coverage/i);
    expect(text).toMatch(/independent source/i);
    // The anti-hallucination anchor.
    expect(text).toMatch(/Activity classification does not affect/i);
  });

  it("explains a benign-consensus score as confident-benign, not thin data", () => {
    const ind = makeIndicator({ type: "domain", value: "example.com" });
    const evidence = [
      makeEvidence({
        id: "vt",
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        signal: "contradicting",
        observedAt: RECENT,
        assertedAt: RECENT,
      }),
      ...[1, 2, 3, 4].map((n) =>
        makeEvidence({
          id: `m${n}`,
          sourceId: "src_otx",
          claimType: "malware_association",
          signal: "supporting",
          sourceConfidence: 0.9,
          observedAt: RECENT,
          assertedAt: RECENT,
        })
      ),
    ];
    const verdict = computeVerdictAsOf(ind, evidence, sources, NOW, { scoringScope: "external" });
    expect(verdict.assembly.benignConsensusCeiling).not.toBeNull();
    const text = describeVerdictConfidence(verdict);
    expect(text).toMatch(/confident benign verdict/i);
    expect(text).not.toMatch(/unknown activity/i);
  });

  it("explains a dominant-clean-majority certainty without claiming literal 100% source coverage", () => {
    const ind = makeIndicator({ type: "ip", value: "203.0.113.42" });
    const verdict = computeVerdictAsOf(
      ind,
      [
        makeEvidence({
          id: "vt_minority",
          sourceId: "src_vt",
          claimType: "reputation_assertion",
          claimValue: "VirusTotal: 2/91 malicious",
          signal: "supporting",
          observedAt: RECENT,
          assertedAt: RECENT,
        }),
      ],
      sources,
      NOW,
      { scoringScope: "external" }
    );
    expect(verdict.assembly.cleanConsensusCertainty).toBe(true);
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
    // A dominant clean majority raises CONFIDENCE, not completeness: coverage stays
    // honest (one reputation dimension of the several expected → thin), while the
    // clean majority keeps confidence high. It must not manufacture full coverage.
    expect(verdict.completeness).toBeLessThan(1);
    expect(verdict.flaggedLowConfidence).toBe(false);
    expect(scoreConfidencePct(verdict)).toBeGreaterThanOrEqual(80);
    const text = describeVerdictConfidence(verdict);
    expect(text).toMatch(/overwhelming clean AV majority/i);
    // Completeness is NOT overstated as full — the explainer reports honest partial
    // coverage, never "treated as complete" or a literal 100%.
    expect(text).not.toMatch(/100% of expected sources present/i);
    expect(text).not.toMatch(/treated as complete/i);
    expect(text).toMatch(/coverage stays honestly partial/i);
    expect(text).toMatch(/of expected sources present/i);
  });

  it("explains a flagged low-confidence score as partial coverage, not activity type", () => {
    const ind = makeIndicator({ id: "ind_sparse", type: "ip", value: "185.186.205.123" });
    // Sparse, non-suppressing evidence → partial coverage → flagged low-confidence.
    const verdict = computeVerdictAsOf(
      ind,
      [
        makeEvidence({
          id: "ev",
          subjectId: "ind_sparse",
          sourceId: "src_abuse",
          claimType: "reputation_assertion",
          signal: "supporting",
          sourceConfidence: 0.2,
          observedAt: RECENT,
          assertedAt: RECENT,
        }),
      ],
      sources,
      NOW,
      { scoringScope: "external" }
    );
    const text = describeVerdictConfidence(verdict);
    if (verdict.flaggedLowConfidence) {
      expect(text).toMatch(/coverage is partial|partial coverage/i);
      expect(text).toMatch(/not because of the activity type/i);
    }
  });
});
