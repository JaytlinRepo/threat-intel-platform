// Manipulable verdicts — the pure recompute behind "click a source, mute it,
// watch the score move." Because computeVerdict is a pure function of its
// evidence set, muting a source is just re-scoring with that source's evidence
// filtered out. This is a SHOWCASE of the deterministic engine, not a
// compromise of it: full and muted are computed from the SAME `now` and the
// SAME scoring options, so the score delta is attributable ONLY to the removed
// source — never to time-decay drift or param drift. No LLM, no I/O.

import { computeVerdict, type VerdictOptions } from "./scoring";
import type { Evidence, Indicator, Source, Verdict } from "./types";

export interface RecomputeMutedInput {
  indicator: Indicator;
  /** The full evidence set the baseline verdict was computed from. */
  evidence: Evidence[];
  sources: Record<string, Source>;
  /** Source ids to mute; their evidence is dropped before re-scoring. */
  mutedSourceIds: readonly string[];
  /**
   * Held constant across both computes so the delta isolates the mute. Pass the
   * baseline verdict's `computedAt` to replay against its original clock;
   * defaults to a single `now` shared by both computes.
   */
  now?: Date;
  /** Same scope + pinned params used for both computes (Lookup passes external). */
  options?: VerdictOptions;
}

export interface RecomputeMutedResult {
  /** Verdict over the full evidence set (the baseline, recomputed here so the
   *  delta is guaranteed apples-to-apples rather than trusting a passed-in one). */
  full: Verdict;
  /** Verdict with the muted sources' evidence removed. */
  muted: Verdict;
  mutedSourceIds: string[];
  /** How many evidence rows the mute removed. */
  mutedEvidenceCount: number;
  /** muted.score - full.score. Negative = the muted source was raising the score. */
  scoreDelta: number;
}

/**
 * Recompute a verdict with one or more sources muted. Pure and deterministic:
 * same inputs → same result. The full and muted verdicts share `now` and
 * `options`, so `scoreDelta` reflects the muted source(s) alone.
 */
export function recomputeVerdictWithMutedSources(
  input: RecomputeMutedInput
): RecomputeMutedResult {
  const now = input.now ?? new Date();
  const muteSet = new Set(input.mutedSourceIds);
  const kept = input.evidence.filter((e) => !muteSet.has(e.sourceId));
  const mutedEvidenceCount = input.evidence.length - kept.length;

  const full = computeVerdict(
    input.indicator,
    input.evidence,
    input.sources,
    now,
    input.options
  );
  const muted = computeVerdict(
    input.indicator,
    kept,
    input.sources,
    now,
    input.options
  );

  return {
    full,
    muted,
    mutedSourceIds: [...muteSet],
    mutedEvidenceCount,
    scoreDelta: muted.score - full.score,
  };
}
