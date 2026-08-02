import { describe, expect, it } from "vitest";
import {
  loadTorCorroborationGuardSnapshot,
  torCorroborationGuardCasesFrom,
  torCorroborationGuardCases,
} from "@/lib/calibration/tor-corroboration-guard";
import { evaluateCalibrationCase } from "@/lib/calibration/evaluate";
import { SCORE_FLOOR_CRITICAL } from "@/lib/scoring";

// OBSERVED-LABEL regression guard: the 14 depth>=2 Tor exits from the
// 2026-07-30 corroboration-depth backtest. Each reaches strong-corroboration
// depth >=2 yet is, by ground truth (curated Tor-exit membership), abused
// shared dual-use infrastructure — NOT a dedicated malicious host. The guard
// asserts corroboration depth alone must NOT push them into the CRITICAL band.
// HIGH (500-780) is engine-INTENDED (torExitCeiling); only crossing CRITICAL
// is the regression this catches (e.g. turning up the parked
// ipCorroborationCoefficientGain or the torExitCeilingBase ramp).
describe("Tor corroboration-depth guard (observed labels)", () => {
  const snapshot = loadTorCorroborationGuardSnapshot();
  // Scored at the frozen clock: strictly AFTER the newest evidence assertion so
  // computeVerdict's as-of filter doesn't skip the fresh strong rows. Scoring at
  // capturedAt would empty the corroborated dimensions and collapse the scores.
  const scoreClock = snapshot.scoredAt || snapshot.capturedAt;

  it("has a populated observed-label snapshot at corroboration depth >= 2", () => {
    expect(snapshot.cases.length).toBeGreaterThan(0);
    const depth2 = snapshot.cases.filter((c) => c.corroborationDepth >= 2);
    expect(depth2.length).toBeGreaterThan(0);
    // These are the FIRST non-rubric (oracle_observed) labels in the corpus.
    const cases = torCorroborationGuardCasesFrom(snapshot);
    expect(cases.length).toBe(snapshot.cases.length);
    expect(cases.every((c) => c.labelProvenance === "oracle_observed")).toBe(true);
    expect(
      cases.every((c) => c.hardConstraints?.includes("must_not_critical_external"))
    ).toBe(true);
  });

  it("no case reaches CRITICAL — corroboration depth must not clear the ceiling", () => {
    const cases = torCorroborationGuardCasesFrom(snapshot);
    for (const c of cases) {
      const result = evaluateCalibrationCase(c, scoreClock);
      expect(
        result.score,
        `${c.id} scored ${result.score} — corroboration depth pushed an abused Tor exit into CRITICAL`
      ).toBeLessThan(SCORE_FLOOR_CRITICAL);
      expect(result.hardConstraintViolations).not.toContain("must_not_critical_external");
    }
  });

  it("aggregate: zero hard-constraint violations across the observed track", () => {
    const cases = torCorroborationGuardCases();
    const violations = cases.reduce(
      (n, c) => n + evaluateCalibrationCase(c, scoreClock).hardConstraintViolations.length,
      0
    );
    expect(violations).toBe(0);
  });
});
