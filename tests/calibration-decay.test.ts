// Decay-behaviour coverage for the calibration gate.
//
// Why this file exists: the calibration gate used to score fixed-date corpus
// evidence against wall-clock `new Date()`, so a GROWING time-decay was applied
// to frozen evidence and the headline bucket accuracy peaked at exactly the
// number of days between CALIBRATION_NOW and "today" (see corpus-version.ts
// 1.6.0). The gate is now PINNED to CALIBRATION_NOW (zero decay). That pin
// removed the accidental decay dependence — but it also removed the gate's only,
// incidental coverage of decay as a scoring mechanism.
//
// This track restores decay coverage DELIBERATELY and in a way that survives the
// coming params re-fit: it asserts the DIRECTION of decay (older evidence must
// not out-score fresher evidence) and guards the pin itself — NOT absolute
// buckets, which the re-fit will move. Direction is a stated property of the
// scoring model; it holds regardless of the absolute scale.

import { describe, expect, it } from "vitest";
import { computeVerdictAsOf } from "@/lib/scoring";
import { evaluateCalibrationCorpus } from "@/lib/calibration/evaluate";
import { buildCalibrationCorpus } from "@/lib/calibration/corpus";
import {
  CALIBRATION_NOW,
  CALIBRATION_SOURCES,
  abuseipdbClaim,
  makeCalibrationEvidence,
  makeCalibrationIndicator,
  vtReputationClaim,
} from "@/lib/calibration/fixtures";

const CAL_NOW_MS = new Date(CALIBRATION_NOW).getTime();
const DAY = 86_400_000;
const asOf = (days: number) => new Date(CAL_NOW_MS + days * DAY);

describe("calibration gate clock is PINNED, not wall-clock", () => {
  it("default evaluation equals explicit CALIBRATION_NOW (guards against a silent revert to new Date())", () => {
    const corpus = buildCalibrationCorpus();
    const pinnedDefault = evaluateCalibrationCorpus(corpus);
    const pinnedExplicit = evaluateCalibrationCorpus(corpus, { now: CALIBRATION_NOW });
    expect(pinnedDefault.bucketAccuracy).toBe(pinnedExplicit.bucketAccuracy);
  });

  it("scoring the SAME corpus at a later clock yields a DIFFERENT accuracy — decay is a real, clock-dependent mechanism", () => {
    // This is the whole reason the gate must be pinned: if this assertion ever
    // fails (accuracy identical across clocks), decay has been disabled and the
    // pin has become a no-op that could silently revert to wall-clock unnoticed.
    const corpus = buildCalibrationCorpus();
    const pinned = evaluateCalibrationCorpus(corpus, { now: CALIBRATION_NOW });
    const aged = evaluateCalibrationCorpus(corpus, { now: asOf(90).toISOString() });
    expect(aged.bucketAccuracy).not.toBe(pinned.bucketAccuracy);
  });
});

describe("score decays monotonically with evidence age (direction only, not absolute buckets)", () => {
  // A mid-strength additive IP case chosen to sit in the smooth-scoring regime:
  // strong-but-not-maximal AbuseIPDB + weak VT, NO GreyNoise-malicious, so it
  // triggers neither the IP composable-reputation floor nor the benign-consensus
  // ceiling. Its score is therefore free to move with the recency multiplier.
  const indicator = makeCalibrationIndicator({ id: "decay_probe", type: "ip", value: "203.0.113.200" });
  const evidence = [
    makeCalibrationEvidence({
      id: "decay_probe_abuse",
      subjectId: "decay_probe",
      sourceId: "src_abuseipdb",
      claimType: "reputation_assertion",
      claimValue: abuseipdbClaim(70, 70),
      signal: "supporting",
      sourceConfidence: 0.75,
    }),
    makeCalibrationEvidence({
      id: "decay_probe_vt",
      subjectId: "decay_probe",
      sourceId: "src_vt",
      claimType: "reputation_assertion",
      claimValue: vtReputationClaim(12, 1, 78),
      signal: "supporting",
      sourceConfidence: 0.45,
    }),
  ];

  const scoreAt = (days: number) =>
    computeVerdictAsOf(indicator, evidence, CALIBRATION_SOURCES, asOf(days), {
      scoringScope: "external",
    }).score;

  it("fresher evidence never scores lower than older evidence", () => {
    const horizons = [0, 30, 90, 180, 365];
    const scores = horizons.map(scoreAt);
    for (let i = 1; i < scores.length; i++) {
      expect(scores[i]).toBeLessThanOrEqual(scores[i - 1]);
    }
  });

  it("decay is material, not a rounding artifact (as-observed strictly outscores a year stale)", () => {
    expect(scoreAt(0)).toBeGreaterThan(scoreAt(365));
  });
});
