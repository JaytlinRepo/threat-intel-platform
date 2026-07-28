/**
 * VT-conditioned measurement — the honest instrument (recall + precision + lead).
 *
 * The oracle track's headline recall (e.g. 94%) was only ever achievable on a
 * sample where VirusTotal was BLIND. When VT already flags an IOC, "we flagged
 * it too" demonstrates nothing — the strict-independent malicious count collapses
 * to ~0 whenever VT is present. A single blended recall number hides which régime
 * produced it, and because MalwareBazaar "recent" rotates, the same blended
 * number moves run-to-run for reasons that have nothing to do with the engine.
 *
 * So this module NEVER emits one number. Four things it keeps separate:
 *
 *   1. recall | VT-blind      — the VALUE PROPOSITION. Of malicious IOCs VT does
 *                               NOT flag, what share do we still catch (carried by
 *                               detonation / first-party non-VT signal)?
 *   2. incremental | VT-flag  — the "do we ADD anything" check. Of malicious IOCs
 *                               VT DOES flag, mute VT and re-score: what share do
 *                               we still catch from independent evidence? ~0 means
 *                               we are merely agreeing with VT, not adding.
 *   3. FALSE-POSITIVE RATE     — recall is meaningless without precision. A benign
 *                               arm (NSRL known-good, signed installers, popular
 *                               OSS release binaries) measures how often the same
 *                               machinery flags legitimate files. Without it, "94%
 *                               recall" could be catching 94% of malware AND every
 *                               installer — the design must be able to tell.
 *   4. LEAD TIME vs VirusTotal — for the cases where VT eventually flagged, how many
 *                               days before VT's first detection did our INDEPENDENT
 *                               (VT-muted) evidence first cross the bar. Measured vs
 *                               VT, NOT vs feed listing: for MalwareBazaar-sourced
 *                               hashes the feed listing ≈ Triage submission (both
 *                               fire when someone finds the sample), so lead-vs-feed
 *                               is structurally near-zero. VT back-fill genuinely
 *                               lags, and "sufficient N days before VirusTotal" is
 *                               the sharp claim. CAVEAT: on hashes enriched today the
 *                               evidence is asserted at pull time, so this is bounded
 *                               by when the evidence existed, not by the engine — the
 *                               real lead-time story lives on INFRASTRUCTURE (CT logs,
 *                               passive DNS) in a phase-2 Feodo/URLhaus backtest.
 *
 * Every metric is reported at TWO thresholds — investigate-worthy (≥200, the
 * oracle-track flag bar, kept primary for comparability) and actionable (≥500).
 * The as-of sweep already scores at every instant, so both crossings are free.
 *
 * Pure and deterministic: no network, no LLM. Tests drive it with synthetic cases.
 */

import { computeVerdict, SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH, type VerdictOptions } from "../scoring";
import { sourceIdForKind } from "../integration-catalog";
import type { OracleAnchoredSnapshotCase } from "./oracle-anchored-corpus";
import type { Evidence, Indicator, Source } from "../types";

/** VirusTotal's seeded source id — the source we partition on and mute. */
export const VT_SOURCE_ID = sourceIdForKind("virustotal");

/** The two reporting bars. Investigate (≥200) is the oracle-track flag threshold,
 *  kept primary for comparability; actionable (≥500) is the block-worthy bar. */
export const THRESHOLD_INVESTIGATE = SCORE_FLOOR_MEDIUM; // 200
export const THRESHOLD_ACTIONABLE = SCORE_FLOOR_HIGH; // 500

/** External scope: the oracle is a community authority, not tenant telemetry —
 *  the same scope oracleAnchoredCasesFrom scores under. Held constant so the
 *  régimes, the VT-mute delta, and the lead-time sweep are all apples-to-apples. */
const SCORING_OPTIONS: VerdictOptions = { scoringScope: "external" };

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export type VtCoverage = "flagging" | "blind";

/** The deliberate sampling strata. Malicious arms are sampled by AGE (fresh vs
 *  aged) but the metric partitions by MEASURED coverage — some old samples stay
 *  VT-blind and that is informative. `benign_known_good` is the precision arm. */
export type VtStratum = "fresh_vt_blind" | "aged_vt_covered" | "benign_known_good";

/**
 * A fixture case: an oracle-anchored case PLUS the condition observed at sampling
 * time. Recording first-seen / family / VT-coverage AS OF sampling is what lets a
 * later re-run distinguish "the signal changed" from "VT simply caught up" — the
 * list is pinned, but the condition is not (VT back-fills detections over weeks).
 */
export interface VtConditionedFixtureCase extends OracleAnchoredSnapshotCase {
  /** abuse.ch `first_seen` — when the labeling feed listed this IOC. Provenance
   *  only: for MB hashes this ≈ Triage submission, so lead-vs-feed is ~0. */
  oracleFirstSeen: string;
  /** When VirusTotal FIRST returned a detection on this IOC (VT's
   *  `first_submission_date` / earliest-flag). The lead-time reference — VT
   *  back-fill lags, so "sufficient N days before this" is the sharp claim.
   *  Absent when VT has never flagged (a still-blind sample): lead-vs-VT is then
   *  unmeasurable and honestly excluded, not counted as zero. */
  vtFirstFlaggedAt?: string;
  /** Malware family / signature at sampling. Provenance only; never scored. */
  family?: string;
  /** VT coverage OBSERVED at sampling. Frozen; compare against the LIVE coverage
   *  to detect VT catch-up on re-run. */
  vtCoverageAtSampling: VtCoverage;
  /** Which régime this case was sampled to populate. */
  stratum: VtStratum;
}

export interface VtConditionedFixture {
  generatedAt: string;
  cases: VtConditionedFixtureCase[];
}

/** VT coverage of an evidence set NOW: flagging iff VirusTotal contributes ≥1
 *  supporting (positive-detection) row. Absent-or-clean src_vt ⇒ blind. This is
 *  the LIVE coverage; compare with `vtCoverageAtSampling` to spot VT catch-up. */
export function vtCoverageOf(evidence: Evidence[]): VtCoverage {
  const flagging = evidence.some(
    (e) => e.sourceId === VT_SOURCE_ID && e.signal === "supporting"
  );
  return flagging ? "flagging" : "blind";
}

/** Evidence with VirusTotal removed — the independent-signal view used for the
 *  incremental-value régime and the lead-time sweep (a "we beat VT" claim built
 *  from VT's own contribution would be circular). */
function withoutVt(evidence: Evidence[]): Evidence[] {
  return evidence.filter((e) => e.sourceId !== VT_SOURCE_ID);
}

function scoreAt(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date
): number {
  return computeVerdict(indicator, evidence, sources, now, SCORING_OPTIONS).score;
}

/**
 * Earliest instant at which THIS evidence set crosses `threshold` under honest
 * as-of replay. Sweeps the distinct `assertedAt` instants (each an evidence
 * arrival event); at each, `computeVerdict(now = instant)` sees only evidence
 * asserted ≤ instant (selectActiveEvidence) and decays from that same instant, so
 * the score equals what the live engine would have produced then. Returns the
 * first instant whose score reaches `threshold`, or null if it never does.
 */
export function earliestSufficiencyDate(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  threshold: number
): Date | null {
  const instants = [...new Set(evidence.map((e) => e.assertedAt))]
    .map((at) => new Date(at))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  for (const instant of instants) {
    if (scoreAt(indicator, evidence, sources, instant) >= threshold) return instant;
  }
  return null;
}

export interface RegimeRecall {
  /** Malicious cases in this régime (the denominator that gives the metric meaning). */
  malicious: number;
  caughtInvestigate: number; // score ≥ 200
  caughtActionable: number; // score ≥ 500
  /** null iff `malicious === 0` — an empty cell is an unmeasured claim, not a zero. */
  recallInvestigate: number | null;
  recallActionable: number | null;
}

export interface BenignArm {
  /** Known-good cases scored — the precision denominator. */
  benign: number;
  flaggedInvestigate: number; // false positives at ≥ 200
  flaggedActionable: number; // false positives at ≥ 500
  falsePositiveRateInvestigate: number | null;
  falsePositiveRateActionable: number | null;
}

export interface LeadTimeStats {
  n: number;
  days: number[];
  min: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  max: number | null;
  /** Share of leads that were sufficient BEFORE the reference (days > 0). */
  aheadOfReferenceShare: number | null;
}

export interface LeadTimeReport {
  /** What the lead is measured against — VirusTotal's first detection. */
  reference: "vt_first_flag";
  /** Independent (VT-muted) sufficiency crossing ≥200, vs VT first-flag. */
  investigate: LeadTimeStats;
  /** Independent (VT-muted) sufficiency crossing ≥500, vs VT first-flag. */
  actionable: LeadTimeStats;
}

export interface VtConditionedMetrics {
  thresholds: { investigate: number; actionable: number };
  /** recall | VT-blind — the value proposition (full verdict; VT adds nothing here). */
  vtBlind: RegimeRecall;
  /** incremental | VT-flagging — recall after muting VT (isolates independent signal). */
  vtFlagging: RegimeRecall;
  /** FALSE-POSITIVE rate over the known-good arm — precision, the second question. */
  benign: BenignArm;
  /** Lead time vs VirusTotal's first detection, at both thresholds. */
  leadTime: LeadTimeReport;
  /** Cases whose LIVE coverage diverged from sampling — VT caught up (or a signal
   *  moved) since the fixture was pinned. Surfaced, never silently folded in. */
  coverageDrift: Array<{ id: string; sampled: VtCoverage; live: VtCoverage }>;
}

/** Nearest-rank percentile over an ASCENDING-sorted array (no interpolation, so a
 *  small-n distribution reports an actual observed value, not a synthetic midpoint). */
function percentile(sortedAsc: number[], q: number): number | null {
  if (sortedAsc.length === 0) return null;
  const rank = Math.ceil(q * sortedAsc.length);
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, rank - 1));
  return sortedAsc[idx];
}

function summarizeLead(days: number[]): LeadTimeStats {
  const sorted = [...days].sort((a, b) => a - b);
  const ahead = sorted.filter((d) => d > 0).length;
  return {
    n: sorted.length,
    days: sorted,
    min: sorted.length === 0 ? null : sorted[0],
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    max: sorted.length === 0 ? null : sorted[sorted.length - 1],
    aheadOfReferenceShare: sorted.length === 0 ? null : ahead / sorted.length,
  };
}

/** Lead vs VT at one threshold: (VT first-flag − independent VT-muted sufficiency)
 *  in days. Null when VT never flagged (no reference) or our independent evidence
 *  never crossed the bar. Positive ⇒ we were sufficient before VirusTotal. */
function leadVsVt(
  c: VtConditionedFixtureCase,
  threshold: number
): number | null {
  if (!c.vtFirstFlaggedAt) return null;
  const reference = new Date(c.vtFirstFlaggedAt).getTime();
  if (Number.isNaN(reference)) return null;
  const suff = earliestSufficiencyDate(c.indicator, withoutVt(c.evidence), c.sources, threshold);
  if (!suff) return null;
  return (reference - suff.getTime()) / MS_PER_DAY;
}

/**
 * Compute recall (VT-blind + VT-flagging, both thresholds), false-positive rate
 * over the known-good arm, and lead time vs VirusTotal. `now` is the measurement
 * instant (evaluate the point-in-time régimes here, and the LIVE-coverage
 * reference); defaults to wall clock, passed explicitly in tests for determinism.
 */
export function computeVtConditionedMetrics(
  fixture: VtConditionedFixture,
  now: Date = new Date()
): VtConditionedMetrics {
  const vtBlind: RegimeRecall = {
    malicious: 0,
    caughtInvestigate: 0,
    caughtActionable: 0,
    recallInvestigate: null,
    recallActionable: null,
  };
  const vtFlagging: RegimeRecall = { ...vtBlind };
  const benign: BenignArm = {
    benign: 0,
    flaggedInvestigate: 0,
    flaggedActionable: 0,
    falsePositiveRateInvestigate: null,
    falsePositiveRateActionable: null,
  };
  const leadInvestigate: number[] = [];
  const leadActionable: number[] = [];
  const coverageDrift: VtConditionedMetrics["coverageDrift"] = [];

  for (const c of fixture.cases) {
    const liveCoverage = vtCoverageOf(c.evidence);
    if (liveCoverage !== c.vtCoverageAtSampling) {
      coverageDrift.push({ id: c.id, sampled: c.vtCoverageAtSampling, live: liveCoverage });
    }

    if (c.oracleDisposition === "confirmed_benign") {
      // Precision arm: how often does the same machinery flag a known-good file?
      benign.benign += 1;
      const score = scoreAt(c.indicator, c.evidence, c.sources, now);
      if (score >= THRESHOLD_INVESTIGATE) benign.flaggedInvestigate += 1;
      if (score >= THRESHOLD_ACTIONABLE) benign.flaggedActionable += 1;
      continue;
    }

    // Malicious recall — VT-blind uses the full verdict (VT contributes nothing);
    // VT-flagging mutes VT so the number reflects INDEPENDENT detection only.
    const regime = liveCoverage === "blind" ? vtBlind : vtFlagging;
    const scored =
      liveCoverage === "blind" ? c.evidence : withoutVt(c.evidence);
    regime.malicious += 1;
    const score = scoreAt(c.indicator, scored, c.sources, now);
    if (score >= THRESHOLD_INVESTIGATE) regime.caughtInvestigate += 1;
    if (score >= THRESHOLD_ACTIONABLE) regime.caughtActionable += 1;

    // Lead vs VT — wherever VT eventually flagged, how early was our independent
    // evidence sufficient? (VT-muted sweep; positive = ahead of VirusTotal.)
    const li = leadVsVt(c, THRESHOLD_INVESTIGATE);
    if (li !== null) leadInvestigate.push(li);
    const la = leadVsVt(c, THRESHOLD_ACTIONABLE);
    if (la !== null) leadActionable.push(la);
  }

  const recall = (hit: number, n: number) => (n === 0 ? null : hit / n);
  vtBlind.recallInvestigate = recall(vtBlind.caughtInvestigate, vtBlind.malicious);
  vtBlind.recallActionable = recall(vtBlind.caughtActionable, vtBlind.malicious);
  vtFlagging.recallInvestigate = recall(vtFlagging.caughtInvestigate, vtFlagging.malicious);
  vtFlagging.recallActionable = recall(vtFlagging.caughtActionable, vtFlagging.malicious);
  benign.falsePositiveRateInvestigate = recall(benign.flaggedInvestigate, benign.benign);
  benign.falsePositiveRateActionable = recall(benign.flaggedActionable, benign.benign);

  return {
    thresholds: { investigate: THRESHOLD_INVESTIGATE, actionable: THRESHOLD_ACTIONABLE },
    vtBlind,
    vtFlagging,
    benign,
    leadTime: {
      reference: "vt_first_flag",
      investigate: summarizeLead(leadInvestigate),
      actionable: summarizeLead(leadActionable),
    },
    coverageDrift,
  };
}
