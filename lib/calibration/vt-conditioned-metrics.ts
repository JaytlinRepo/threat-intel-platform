/**
 * VT-conditioned measurement — the honest, two-number instrument.
 *
 * The oracle track's headline recall (e.g. 94%) was only ever achievable on a
 * sample where VirusTotal was BLIND. When VT already flags an IOC, "we flagged
 * it too" demonstrates nothing — the strict-independent malicious count collapses
 * to ~0 whenever VT is present. A single blended recall number hides which régime
 * produced it, and because MalwareBazaar "recent" rotates, the same blended
 * number moves run-to-run for reasons that have nothing to do with the engine.
 *
 * So this module NEVER emits one number. It partitions the malicious cases by VT
 * coverage and reports two régimes that answer two different questions:
 *
 *   1. recall | VT-blind      — the VALUE PROPOSITION. Of malicious IOCs VT does
 *                               NOT flag, what share do we still catch (carried by
 *                               detonation / first-party non-VT signal)? This is
 *                               the number no competitor can state.
 *   2. incremental | VT-flag  — the "do we ADD anything" check. Of malicious IOCs
 *                               VT DOES flag, mute VT and re-score: what share do
 *                               we still catch from independent evidence? A ~0 here
 *                               means we are merely agreeing with VT, not adding.
 *
 * Plus the headline the buyer actually cares about — LEAD TIME: for the VT-blind
 * catches, how many days before the labeling feed listed the IOC did our evidence
 * first become sufficient (score crossed the flag threshold). Computed by an
 * honest as-of replay: `computeVerdict`'s `now` is simultaneously the evidence
 * as-of boundary and the decay clock, so scoring at successive assertedAt instants
 * reconstructs exactly what the live engine would have said at each moment.
 *
 * Pure and deterministic: no network, no LLM. Tests drive it with synthetic cases.
 */

import { computeVerdict, SCORE_FLOOR_MEDIUM, type VerdictOptions } from "../scoring";
import { recomputeVerdictWithMutedSources } from "../scoring-source-mute";
import { sourceIdForKind } from "../integration-catalog";
import type { OracleAnchoredSnapshotCase } from "./oracle-anchored-corpus";
import type { Evidence, Indicator, Source } from "../types";

/** VirusTotal's seeded source id — the source we partition on and mute. */
export const VT_SOURCE_ID = sourceIdForKind("virustotal");

/** External scope: the oracle is a community authority, not tenant telemetry —
 *  the same scope oracleAnchoredCasesFrom scores under. Held constant so the two
 *  régimes and the VT-mute delta are all apples-to-apples. */
const SCORING_OPTIONS: VerdictOptions = { scoringScope: "external" };

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export type VtCoverage = "flagging" | "blind";

/** The deliberate sampling strata. Both MUST be populated or a régime's cell is
 *  empty and its metric is null — an unmeasured claim, not a measured zero. */
export type VtStratum = "fresh_vt_blind" | "aged_vt_covered";

/**
 * A fixture case: an oracle-anchored case PLUS the condition observed at sampling
 * time. Recording first-seen / family / VT-coverage AS OF sampling is what lets a
 * later re-run distinguish "the signal changed" from "VT simply caught up" — the
 * list is pinned, but the condition is not (VT back-fills detections over weeks).
 */
export interface VtConditionedFixtureCase extends OracleAnchoredSnapshotCase {
  /** abuse.ch `first_seen` — when the labeling feed publicly listed this IOC.
   *  The reference point for lead time (days before listing we were sufficient). */
  oracleFirstSeen: string;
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

function scoreAt(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  now: Date
): number {
  return computeVerdict(indicator, evidence, sources, now, SCORING_OPTIONS).score;
}

const isCaught = (score: number): boolean => score >= SCORE_FLOOR_MEDIUM;

/**
 * Earliest instant at which THIS case would have crossed the flag threshold under
 * honest as-of replay. Sweeps the distinct `assertedAt` instants (each an evidence
 * arrival event); at each, `computeVerdict(now = instant)` sees only evidence
 * asserted ≤ instant (selectActiveEvidence) and decays from that same instant, so
 * the score equals what the live engine would have produced then. Returns the
 * first instant whose score is caught, or null if the case never reaches it.
 */
export function earliestSufficiencyDate(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>
): Date | null {
  const instants = [...new Set(evidence.map((e) => e.assertedAt))]
    .map((at) => new Date(at))
    .filter((d) => !Number.isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());

  for (const instant of instants) {
    if (isCaught(scoreAt(indicator, evidence, sources, instant))) return instant;
  }
  return null;
}

/**
 * Lead time in days for a VT-blind malicious case: (feed listing − sufficiency).
 * Positive ⇒ our evidence was sufficient BEFORE the feed listed the IOC — the
 * days of warning we bought over the public feed. Null when the case never became
 * sufficient (a miss has no lead time). Not fractional-clamped: a negative value
 * is meaningful (we only caught up AFTER the listing) and must stay visible.
 */
export function leadTimeDays(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  oracleFirstSeen: string
): number | null {
  const sufficiency = earliestSufficiencyDate(indicator, evidence, sources);
  if (!sufficiency) return null;
  const listed = new Date(oracleFirstSeen).getTime();
  if (Number.isNaN(listed)) return null;
  return (listed - sufficiency.getTime()) / MS_PER_DAY;
}

export interface RegimeRecall {
  /** Malicious cases in this régime (the denominator that gives the metric meaning). */
  malicious: number;
  caught: number;
  /** null iff `malicious === 0` — an empty cell is an unmeasured claim, not a zero. */
  recall: number | null;
}

export interface LeadTimeDistribution {
  n: number;
  days: number[];
  min: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
  max: number | null;
  /** Share of catches whose evidence was sufficient BEFORE the feed listing (days > 0). */
  aheadOfFeedShare: number | null;
}

export interface VtConditionedMetrics {
  /** recall | VT-blind — the value proposition (full verdict; VT adds nothing here). */
  vtBlind: RegimeRecall;
  /** incremental | VT-flagging — recall after muting VT (isolates independent signal). */
  vtFlagging: RegimeRecall;
  /** Lead-time distribution over the VT-blind CATCHES only. */
  leadTime: LeadTimeDistribution;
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

/**
 * Compute the two-régime recall split + lead-time distribution over a fixture.
 * `now` is the measurement instant (the state to evaluate the VT-flagging arm at,
 * and the LIVE-coverage reference); defaults to wall clock, passed explicitly in
 * tests for determinism.
 */
export function computeVtConditionedMetrics(
  fixture: VtConditionedFixture,
  now: Date = new Date()
): VtConditionedMetrics {
  const vtBlind: RegimeRecall = { malicious: 0, caught: 0, recall: null };
  const vtFlagging: RegimeRecall = { malicious: 0, caught: 0, recall: null };
  const leadDays: number[] = [];
  const coverageDrift: VtConditionedMetrics["coverageDrift"] = [];

  for (const c of fixture.cases) {
    const liveCoverage = vtCoverageOf(c.evidence);
    if (liveCoverage !== c.vtCoverageAtSampling) {
      coverageDrift.push({ id: c.id, sampled: c.vtCoverageAtSampling, live: liveCoverage });
    }

    // Only malicious cases carry recall; benign specificity lives in the oracle track.
    if (c.oracleDisposition !== "confirmed_malicious") continue;

    if (liveCoverage === "blind") {
      // Value proposition: full verdict recall (VT contributes nothing when blind).
      vtBlind.malicious += 1;
      const caught = isCaught(scoreAt(c.indicator, c.evidence, c.sources, now));
      if (caught) {
        vtBlind.caught += 1;
        // Lead time only for CATCHES — a miss has no "how early" to report.
        const lt = leadTimeDays(c.indicator, c.evidence, c.sources, c.oracleFirstSeen);
        if (lt !== null) leadDays.push(lt);
      }
    } else {
      // Incremental value: mute VT, ask whether independent evidence still flags.
      vtFlagging.malicious += 1;
      const { muted } = recomputeVerdictWithMutedSources({
        indicator: c.indicator,
        evidence: c.evidence,
        sources: c.sources,
        mutedSourceIds: [VT_SOURCE_ID],
        now,
        options: SCORING_OPTIONS,
      });
      if (isCaught(muted.score)) vtFlagging.caught += 1;
    }
  }

  vtBlind.recall = vtBlind.malicious === 0 ? null : vtBlind.caught / vtBlind.malicious;
  vtFlagging.recall =
    vtFlagging.malicious === 0 ? null : vtFlagging.caught / vtFlagging.malicious;

  const sorted = [...leadDays].sort((a, b) => a - b);
  const ahead = sorted.filter((d) => d > 0).length;
  const leadTime: LeadTimeDistribution = {
    n: sorted.length,
    days: sorted,
    min: sorted.length === 0 ? null : sorted[0],
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    max: sorted.length === 0 ? null : sorted[sorted.length - 1],
    aheadOfFeedShare: sorted.length === 0 ? null : ahead / sorted.length,
  };

  return { vtBlind, vtFlagging, leadTime, coverageDrift };
}
