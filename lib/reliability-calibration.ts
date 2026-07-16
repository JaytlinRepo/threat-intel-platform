// Learn source reliability from analyst dispositions. A disposition is ground
// truth about whether an indicator was actually malicious; we reward sources
// that voted with the truth and penalize those that voted against it, in small
// bounded steps scaled by how much each source influenced the verdict.
//
// Pure and deterministic: callers recompute the verdict decomposition, call
// this, and persist each adjustment via updateSourceWithHistory (which appends a
// SourceHistory snapshot, so point-in-time replay stays honest).

import type { DispositionOutcome, Source, VerdictFactor } from "./types";

export type ReliabilityGroundTruth = "malicious" | "benign";

export interface ReliabilityCalibrationParams {
  /** Penalty magnitude for a wrong vote, before influence scaling. */
  step: number;
  /** Reward is deliberately gentler than penalty (errors are more informative,
   *  and it keeps reliabilities from saturating when most verdicts are correct). */
  rewardScale: number;
  /** Reliability is clamped to [min, max]. */
  min: number;
  max: number;
  /** Ignore sources whose absolute net contribution is below this — they did
   *  not materially move the verdict, so the disposition says nothing about them. */
  minAbsContribution: number;
}

export const DEFAULT_RELIABILITY_CALIBRATION: ReliabilityCalibrationParams = {
  step: 0.02,
  rewardScale: 0.5,
  min: 0.3,
  max: 0.99,
  minAbsContribution: 1,
};

export interface ReliabilityAdjustment {
  sourceId: string;
  from: number;
  to: number;
  delta: number;
  correct: boolean;
}

/** Disposition outcome → ground truth about the indicator, or null (no signal). */
export function groundTruthFromOutcome(
  outcome: DispositionOutcome
): ReliabilityGroundTruth | null {
  switch (outcome) {
    case "false_positive":
      return "benign";
    case "blocked":
    case "bypassed":
      return "malicious";
    case "no_encounter":
    case "pending":
      return null;
  }
}

/**
 * Per-source reliability adjustments implied by one disposition. Empty when the
 * outcome carries no ground truth (no_encounter / pending) or no source voted
 * materially. Never mutates its inputs.
 */
export function computeReliabilityAdjustments(input: {
  outcome: DispositionOutcome;
  factors: readonly VerdictFactor[];
  sources: Record<string, Source>;
  params?: Partial<ReliabilityCalibrationParams>;
}): ReliabilityAdjustment[] {
  const truth = groundTruthFromOutcome(input.outcome);
  if (!truth) return [];
  const params = { ...DEFAULT_RELIABILITY_CALIBRATION, ...input.params };
  const truthMalicious = truth === "malicious";

  // Net signed contribution per source (a source can emit several claim types).
  const netBySource = new Map<string, number>();
  for (const factor of input.factors) {
    netBySource.set(
      factor.sourceId,
      (netBySource.get(factor.sourceId) ?? 0) + factor.contribution
    );
  }

  const maxAbs = Math.max(
    1,
    ...[...netBySource.values()].map((value) => Math.abs(value))
  );

  const out: ReliabilityAdjustment[] = [];
  for (const [sourceId, net] of netBySource) {
    if (Math.abs(net) < params.minAbsContribution) continue; // did not vote materially
    if (net === 0) continue; // neutral only
    const source = input.sources[sourceId];
    if (!source) continue;

    const votedMalicious = net > 0;
    const correct = votedMalicious === truthMalicious;
    const influence = Math.min(1, Math.abs(net) / maxAbs);
    const magnitude = params.step * influence * (correct ? params.rewardScale : 1);
    const delta = correct ? magnitude : -magnitude;

    const from = source.reliability;
    const to = clamp(from + delta, params.min, params.max);
    if (to === from) continue; // already clamped — no observable change

    out.push({ sourceId, from, to, delta: to - from, correct });
  }

  return out;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export interface ReliabilityAggregationParams extends ReliabilityCalibrationParams {
  /** Cap the total reliability change proposed for a source in one review window. */
  maxDrift: number;
  /** Minimum dispositions touching a source before a change is proposed — one
   *  noisy disposition should never move a source. */
  minObservations: number;
}

export const DEFAULT_RELIABILITY_AGGREGATION: ReliabilityAggregationParams = {
  ...DEFAULT_RELIABILITY_CALIBRATION,
  maxDrift: 0.1,
  minObservations: 3,
};

export interface ReliabilityProposal {
  sourceId: string;
  currentReliability: number;
  proposedReliability: number;
  netDelta: number;
  correctVotes: number;
  wrongVotes: number;
  dispositionCount: number;
}

/**
 * Aggregate a window of dispositions into one reviewable proposal per source.
 * Sums each source's per-disposition nudges, caps the total drift, and drops
 * anything below the evidence floor. Pure — the caller reviews/approves, then
 * persists via updateSourceWithHistory. Sorted by largest proposed move first.
 */
export function aggregateReliabilityProposals(input: {
  observations: ReadonlyArray<{
    outcome: DispositionOutcome;
    factors: readonly VerdictFactor[];
  }>;
  sources: Record<string, Source>;
  params?: Partial<ReliabilityAggregationParams>;
}): ReliabilityProposal[] {
  const params = { ...DEFAULT_RELIABILITY_AGGREGATION, ...input.params };

  type Acc = { sumDelta: number; correct: number; wrong: number; count: number };
  const acc = new Map<string, Acc>();

  for (const observation of input.observations) {
    const adjustments = computeReliabilityAdjustments({
      outcome: observation.outcome,
      factors: observation.factors,
      sources: input.sources,
      params,
    });
    for (const adjustment of adjustments) {
      const row = acc.get(adjustment.sourceId) ?? {
        sumDelta: 0,
        correct: 0,
        wrong: 0,
        count: 0,
      };
      row.sumDelta += adjustment.delta;
      row.count += 1;
      if (adjustment.correct) row.correct += 1;
      else row.wrong += 1;
      acc.set(adjustment.sourceId, row);
    }
  }

  const proposals: ReliabilityProposal[] = [];
  for (const [sourceId, row] of acc) {
    if (row.count < params.minObservations) continue;
    const source = input.sources[sourceId];
    if (!source) continue;
    const capped = clamp(row.sumDelta, -params.maxDrift, params.maxDrift);
    const proposed = clamp(source.reliability + capped, params.min, params.max);
    if (proposed === source.reliability) continue;
    proposals.push({
      sourceId,
      currentReliability: source.reliability,
      proposedReliability: proposed,
      netDelta: proposed - source.reliability,
      correctVotes: row.correct,
      wrongVotes: row.wrong,
      dispositionCount: row.count,
    });
  }

  return proposals.sort((a, b) => Math.abs(b.netDelta) - Math.abs(a.netDelta));
}
