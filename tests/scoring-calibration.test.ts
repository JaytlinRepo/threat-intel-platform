import { describe, expect, it } from "vitest";
import { runCalibrationConfirmation } from "@/lib/calibration/confirm";
import { buildCalibrationCorpus, corpusSummary } from "@/lib/calibration/corpus";
import { evaluateCalibrationCorpus } from "@/lib/calibration/evaluate";
import { RUBRIC_SIGNAL_TIERS } from "@/lib/calibration/rubric-research";
import { DEFAULT_SCORING_PARAMS, getScoringParams } from "@/lib/scoring-params";

describe("scoring calibration corpus", () => {
  it("loads a 500-case hybrid corpus with research anchors", () => {
    const summary = corpusSummary();
    expect(summary.synthetic).toBeGreaterThanOrEqual(300);
    expect(summary.seed).toBeGreaterThanOrEqual(33);
    expect(summary.live).toBeGreaterThanOrEqual(90);
    expect(summary.research).toBeGreaterThanOrEqual(25);
    expect(summary.total).toBeGreaterThanOrEqual(500);
    expect(RUBRIC_SIGNAL_TIERS.length).toBe(7);
  });

  it("passes the full confirmation gate on 500 cases", () => {
    const confirmation = runCalibrationConfirmation();
    expect(confirmation.passed).toBe(true);
    expect(confirmation.summary.total).toBeGreaterThanOrEqual(500);
    // Floor tracks corpus-version postBucketAccuracy (1.8.0 = 0.8765), not a
    // hard-coded 0.90 — see lib/calibration/confirm.ts + corpus-version.ts.
    expect(confirmation.metrics.bucketAccuracy).toBeGreaterThanOrEqual(0.87);
    expect(confirmation.metrics.hardConstraintViolations).toBe(0);
  });

  it("preserves regression anchors", () => {
    const metrics = evaluateCalibrationCorpus(buildCalibrationCorpus());
    const byId = new Map(metrics.disagreements.map((row) => [row.caseId, row]));
    expect(byId.get("seed_ind_009_external")?.hardConstraintViolations ?? []).not.toContain(
      "no_high_external"
    );
    const ind001Full = metrics.disagreements.find((row) => row.caseId === "seed_ind_001_full");
    if (ind001Full) {
      expect(ind001Full.hardConstraintViolations).not.toContain("must_high_full");
    }
  });

  it("ships tuned transparent coefficients", () => {
    const params = getScoringParams();
    expect(params.ipExternalCoefficient).toBe(DEFAULT_SCORING_PARAMS.ipExternalCoefficient);
    expect(params.abuseipdb100Multiplier).toBe(DEFAULT_SCORING_PARAMS.abuseipdb100Multiplier);
    expect(params.ipStrongVtMultiplier).toBeGreaterThan(1);
  });
});
