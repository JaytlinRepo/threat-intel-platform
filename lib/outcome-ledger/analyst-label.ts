/**
 * Bridge: a human-recorded Lookup disposition → the calibration corpus as an
 * OBSERVED (non-rubric) label.
 *
 * Analyst labels are a DIFFERENT epistemic class than the held-out oracle reveals
 * the ledger already collects: they are immediate human judgment, not a delayed
 * objective feed, and they carry weaker authority. So they enter the SAME
 * anonymized `ModelCalibrationSample` table but tagged `labelSource="analyst"`,
 * and they stay OUT of the default (oracle-only) calibration read until a consumer
 * deliberately opts in. Physically co-located, logically never blended.
 *
 * First-capture only (≤1 sample per session): re-labelling an existing outcome
 * does NOT re-emit, so a toggling analyst can't flood the cross-tenant table (the
 * anonymized sample has no indicator id, so it can't be superseded at read time).
 * The action decides "first capture"; this module only knows how to shape + write.
 */

import { isPersistenceEnabled } from "@/lib/persistence/config";
import { bucketFromScore, computeScoreConfidence } from "@/lib/scoring";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { LookupAnalystOutcome } from "@/lib/ide/lookup-analyst-outcome";
import {
  recordCalibrationSamples,
  type CalibrationSampleInput,
} from "./calibration-samples";
import { isOutcomeLedgerLiveEnabled } from "./live-config";
import { utcDayBucket } from "./lookup-snapshot";

/**
 * Project the 4-value analyst enum onto the binary calibration disposition:
 *  - malicious      → confirmed_malicious
 *  - benign         → confirmed_benign
 *  - false_positive → confirmed_benign  (the malicious verdict was wrong; truth is benign)
 *  - inconclusive   → null              (no ground truth asserted — excluded from the corpus)
 */
export function mapAnalystOutcomeToCalibrationDisposition(
  outcome: LookupAnalystOutcome
): "confirmed_malicious" | "confirmed_benign" | null {
  switch (outcome) {
    case "malicious":
      return "confirmed_malicious";
    case "benign":
      return "confirmed_benign";
    case "false_positive":
      return "confirmed_benign";
    case "inconclusive":
      return null;
  }
}

/**
 * Shape one anonymized calibration sample from an analyst disposition. Returns
 * null when there's no verdict to grade or the outcome asserts no ground truth
 * (inconclusive) — so an empty/undecidable label never lands in the corpus.
 * `leadTimeDays`/`revealedAt` are null: analyst labels have no lead-time semantics
 * (they grade the current score, not a future reveal).
 */
export function buildAnalystCalibrationSample(
  session: LookupSessionWithVerdict,
  outcome: LookupAnalystOutcome,
  scoredAt: Date = utcDayBucket()
): CalibrationSampleInput | null {
  if (!session.verdict) return null;
  const disposition = mapAnalystOutcomeToCalibrationDisposition(outcome);
  if (!disposition) return null;
  return {
    indicatorType: session.indicatorType,
    scoredAt,
    score: session.verdict.score,
    bucket: bucketFromScore(session.verdict.score),
    confidence:
      session.verdictChip?.confidence ?? computeScoreConfidence(session.verdict),
    disposition,
    labelSource: "analyst",
    leadTimeDays: null,
    revealedAt: null,
  };
}

/**
 * Fire-and-forget: deposit the analyst label into the calibration corpus. Gated
 * on the same flywheel switch as the oracle snapshot (`OUTCOME_LEDGER_LIVE`) and
 * on persistence. Written via the raw client inside `recordCalibrationSamples`
 * (the sample table has no RLS — it's anonymized). Never blocks the caller; the
 * caller is responsible for the first-capture check.
 */
export function scheduleAnalystCalibrationSample(
  session: LookupSessionWithVerdict,
  outcome: LookupAnalystOutcome
): void {
  if (!isOutcomeLedgerLiveEnabled()) return;
  if (!isPersistenceEnabled()) return;
  const sample = buildAnalystCalibrationSample(session, outcome);
  if (!sample) return;

  void recordCalibrationSamples([sample]).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[outcome-ledger] analyst calibration sample failed: ${message}`);
  });
}
