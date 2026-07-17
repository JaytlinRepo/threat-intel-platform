import { describe, expect, it } from "vitest";
import {
  computeVerdictAsOf,
  computeScoreConfidence,
  MODEL_BUCKET_CALIBRATION,
} from "@/lib/scoring";
import type { Source } from "@/lib/types";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";

const RECENT = "2026-05-14T00:00:00.000Z";
const sources: Record<string, Source> = {
  src_vt: makeSource({ id: "src_vt", category: "vendor", reliability: 0.7 }),
  src_otx: makeSource({ id: "src_otx", category: "open_source", reliability: 0.55 }),
  src_mand: makeSource({ id: "src_mand", category: "feed", reliability: 0.86 }),
};

describe("MODEL_BUCKET_CALIBRATION", () => {
  it("keeps every bucket at ≥90% reliability, with 'low' the floor", () => {
    const values = [
      MODEL_BUCKET_CALIBRATION.low,
      MODEL_BUCKET_CALIBRATION.medium,
      MODEL_BUCKET_CALIBRATION.high,
      MODEL_BUCKET_CALIBRATION.critical,
    ];
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.9);
    expect(MODEL_BUCKET_CALIBRATION.low).toBeLessThanOrEqual(MODEL_BUCKET_CALIBRATION.medium);
    expect(MODEL_BUCKET_CALIBRATION.low).toBeLessThan(1);
  });
});

describe("confidence is capped by model reliability at the bucket", () => {
  it("an ordinary low verdict cannot exceed the model's low-bucket reliability", () => {
    const ind = makeIndicator({ id: "ind_low", type: "domain", value: "ordinary.example" });
    const verdict = computeVerdictAsOf(
      ind,
      [
        makeEvidence({
          id: "ev",
          subjectId: "ind_low",
          sourceId: "src_mand",
          claimType: "reputation_assertion",
          signal: "supporting",
          sourceConfidence: 0.9,
          observedAt: RECENT,
          assertedAt: RECENT,
        }),
      ],
      sources,
      NOW,
      { scoringScope: "external" }
    );
    expect(verdict.assembly.benignConsensusCeiling).toBeNull();
    // confidence = evidenceQuality(≤1) × low-bucket reliability → ≤ reliability.
    expect(computeScoreConfidence(verdict)).toBeLessThanOrEqual(
      MODEL_BUCKET_CALIBRATION.low + 1e-9
    );
  });

  it("benign-consensus is exempt — it can exceed the generic low-bucket cap", () => {
    const ind = makeIndicator({ id: "ind_bc", type: "domain", value: "example.com" });
    const evidence = [
      makeEvidence({
        id: "vt",
        subjectId: "ind_bc",
        sourceId: "src_vt",
        claimType: "reputation_assertion",
        signal: "contradicting",
        observedAt: RECENT,
        assertedAt: RECENT,
      }),
      ...[1, 2, 3, 4].map((n) =>
        makeEvidence({
          id: `m${n}`,
          subjectId: "ind_bc",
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
    const conf = computeScoreConfidence(verdict);
    // Exempt from the low-bucket cap: confidence is NOT reduced by ×low-reliability
    // (which would drop it to ~conf × 0.9). It sits near the evidence ceiling.
    expect(conf).toBeGreaterThan(0.85);
    expect(conf).toBeGreaterThan(MODEL_BUCKET_CALIBRATION.low * 0.95);
  });
});
