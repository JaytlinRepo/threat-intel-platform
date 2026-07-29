/**
 * Remediation signal — evidence-of-absence treated as AFFIRMATIVE.
 *
 * A clean scan is usually handled as a passive absence: it lowers the raw score
 * and nothing more. But when a comprehensive detection-grade panel actively looks
 * at an indicator and finds NOTHING — 94 engines return harmless — that silence
 * is not "we don't know." It is a positive assertion: a large, capable set of
 * detectors deliberately examined this host and did not flag it. When such a scan
 * is NEWER than the indicator's last malicious observation, it is affirmative
 * evidence that a past compromise was REMEDIATED, not merely that the signal went
 * quiet. This is the second half of the denverite.com fix: the temporal shape
 * knows a clean read superseded the detection; this module lets that clean read
 * COUNT for something — a confident "remediated," not a hesitant "low score."
 *
 * The affirmative strength is gated on BREADTH: absence across a broad panel is
 * meaningful (many capable detectors looked); absence from a shallow scan is not
 * (one or two engines' silence proves little). Only a broad clean panel that
 * post-dates the last detection produces a remediation signal.
 *
 * Scope: hosts only (domain/url). A domain is mutable — it can be cleaned. An IP
 * "going clean" is more often reassignment than remediation, and a hash is
 * immutable (a malicious file's digest is malicious forever), so neither earns a
 * remediation reading. Purely descriptive — like disposition and temporal shape,
 * it never changes the score.
 */

import { parseVtAnalysisStatsFromClaim, resolveVtReputationSignal } from "./vt-reputation";
import type { Evidence, IndicatorType, RemediationSignal, TemporalShape } from "./types";

export type { RemediationSignal } from "./types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Minimum panel breadth for a clean scan to count as AFFIRMATIVE absence. A
 * comprehensive multi-engine scan's silence is evidence; a shallow one's is not.
 * Set well above the meaningful-detection floor (≥3 engines) because asserting a
 * NEGATIVE ("nothing is here") needs more coverage than asserting a positive.
 */
export const AFFIRMATIVE_CLEAN_MIN_ENGINES = 20;

/**
 * Compute the affirmative remediation signal, or null when none applies. Reads
 * the full active evidence set and the already-computed temporal shape; never
 * mutates either and never touches the score.
 */
export function computeRemediationSignal(
  activeEvidence: Evidence[],
  temporal: TemporalShape | null,
  indicatorType: IndicatorType,
  asOf: Date
): RemediationSignal | null {
  // Remediation is a HOST concept — see module header.
  if (indicatorType !== "domain" && indicatorType !== "url") return null;
  // Nothing to remediate if there was never a malicious observation.
  if (!temporal || temporal.lastMaliciousAt === null) return null;

  const lastMalMs = new Date(temporal.lastMaliciousAt).getTime();
  let clearedAt: string | null = null;
  let clearingPanel = 0;
  for (const ev of activeEvidence) {
    if (ev.signal !== "contradicting") continue;
    const stats = parseVtAnalysisStatsFromClaim(ev.claimValue);
    if (!stats) continue;
    const res = resolveVtReputationSignal(stats);
    // A detection-grade CLEAN read across a broad panel — affirmative absence.
    if (res.consensusBand !== "clean") continue;
    if (res.total < AFFIRMATIVE_CLEAN_MIN_ENGINES) continue;
    // Must post-date the last detection to be a SUPERSEDING clean read.
    const obsMs = new Date(ev.observedAt).getTime();
    if (obsMs <= lastMalMs) continue;
    if (clearedAt === null || obsMs > new Date(clearedAt).getTime()) {
      clearedAt = ev.observedAt;
      clearingPanel = res.total;
    }
  }

  if (clearedAt === null) return null;

  const cleanForDays = Math.max(0, Math.floor((asOf.getTime() - new Date(clearedAt).getTime()) / MS_PER_DAY));
  return {
    clearingPanel,
    clearedAt,
    supersededDetectionAt: temporal.lastMaliciousAt,
    cleanForDays,
  };
}
