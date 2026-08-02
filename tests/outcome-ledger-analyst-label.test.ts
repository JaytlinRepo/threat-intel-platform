// The bridge that turns a human-recorded Lookup disposition into an OBSERVED
// (non-rubric) calibration sample. Verifies the 4→2 enum projection, the
// conditional discipline (no verdict / inconclusive → no sample), and that every
// emitted sample is stamped labelSource="analyst" with null lead-time — so it can
// never masquerade as an objective delayed-truth oracle reveal.

import { describe, expect, it } from "vitest";
import {
  buildAnalystCalibrationSample,
  mapAnalystOutcomeToCalibrationDisposition,
} from "@/lib/outcome-ledger/analyst-label";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { makeVerdict } from "./fixtures";
import { DEFAULT_SCORING_PARAMS } from "@/lib/scoring-params";

function makeLookupView(
  over: Partial<LookupSessionWithVerdict> = {}
): LookupSessionWithVerdict {
  const verdict = makeVerdict({ score: 720, scoringParams: DEFAULT_SCORING_PARAMS });
  return {
    id: "ls_al_1",
    indicatorType: "ip",
    value: "45.148.10.141",
    normalizedValue: "45.148.10.141",
    enrichment: null,
    brief: null,
    mitreTechniqueIds: [],
    inferredActivityClass: "c2",
    notes: null,
    analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: "2026-08-01T00:00:00.000Z",
    lastViewedAt: "2026-08-01T00:00:00.000Z",
    verdict,
    verdictEvidence: [],
    verdictSources: [],
    verdictChip: {
      score: 720,
      uncertaintyLow: 600,
      uncertaintyHigh: 820,
      completeness: 0.7,
      confidence: 0.62,
      severity: "high",
    },
    traits: [],
    tags: [],
    intelProfile: null,
    glanceWhy: null,
    ...over,
  };
}

describe("mapAnalystOutcomeToCalibrationDisposition", () => {
  it("projects the 4-value analyst enum onto the binary calibration space", () => {
    expect(mapAnalystOutcomeToCalibrationDisposition("malicious")).toBe("confirmed_malicious");
    expect(mapAnalystOutcomeToCalibrationDisposition("benign")).toBe("confirmed_benign");
    // A false positive means the malicious verdict was WRONG → ground truth is benign.
    expect(mapAnalystOutcomeToCalibrationDisposition("false_positive")).toBe("confirmed_benign");
    // Inconclusive asserts no ground truth → excluded from the corpus.
    expect(mapAnalystOutcomeToCalibrationDisposition("inconclusive")).toBeNull();
  });
});

describe("buildAnalystCalibrationSample", () => {
  it("stamps analyst provenance and null lead-time on a malicious label", () => {
    const sample = buildAnalystCalibrationSample(makeLookupView(), "malicious");
    expect(sample).not.toBeNull();
    expect(sample!.labelSource).toBe("analyst");
    expect(sample!.disposition).toBe("confirmed_malicious");
    expect(sample!.leadTimeDays).toBeNull();
    expect(sample!.revealedAt).toBeNull();
    expect(sample!.indicatorType).toBe("ip");
    expect(sample!.score).toBe(720);
    expect(sample!.bucket).toBe("high");
    expect(sample!.confidence).toBe(0.62);
  });

  it("maps a false positive to a benign ground-truth sample", () => {
    const sample = buildAnalystCalibrationSample(makeLookupView(), "false_positive");
    expect(sample!.disposition).toBe("confirmed_benign");
    expect(sample!.labelSource).toBe("analyst");
  });

  it("emits nothing for an inconclusive label (no ground truth asserted)", () => {
    expect(buildAnalystCalibrationSample(makeLookupView(), "inconclusive")).toBeNull();
  });

  it("emits nothing when there is no verdict to grade", () => {
    expect(
      buildAnalystCalibrationSample(makeLookupView({ verdict: null }), "malicious")
    ).toBeNull();
  });
});
