// Source-consensus dampening — score movement requires a vendor/analyst direction,
// and splits (1 malicious vs many clean, or vice versa) moderate the delta.

import { computeSourceAgreement, type SourceAgreement } from "./source-agreement";
import { getScoringParams } from "./scoring-params";
import type { AggregationBreakdown, Evidence, Source } from "./types";

/** Neutral vendors count fractionally toward "malice not demonstrated" in split views. */
export function getNeutralSourceOpposeWeight(): number {
  return getScoringParams().neutralSourceOpposeWeight;
}

/** @deprecated Use getNeutralSourceOpposeWeight */
export const NEUTRAL_SOURCE_OPPOSE_WEIGHT = getScoringParams().neutralSourceOpposeWeight;

export function directionalWeightedTotals(breakdown: AggregationBreakdown): {
  positiveTotal: number;
  negativeTotal: number;
} {
  let positiveTotal = 0;
  let negativeTotal = 0;
  for (const dimension of breakdown.dimensions) {
    if (dimension.discountedTotal > 0) positiveTotal += dimension.discountedTotal;
    else negativeTotal += Math.abs(dimension.discountedTotal);
  }
  return { positiveTotal, negativeTotal };
}

function decisivePool(agreement: Pick<SourceAgreement, "supporting" | "contradicting" | "neutral">): number {
  return (
    agreement.supporting +
    agreement.contradicting +
    agreement.neutral * getNeutralSourceOpposeWeight()
  );
}

/** Share of decisive sources that asserted malice (supporting). */
export function maliciousSourceShare(
  agreement: Pick<SourceAgreement, "supporting" | "contradicting" | "neutral">
): number {
  const pool = decisivePool(agreement);
  if (pool === 0 || agreement.supporting === 0) return 0;
  return agreement.supporting / pool;
}

/**
 * Multiplier in [0, 1] for the direction of net evidence — unanimous aligned
 * sources → 1; a 3-vs-1 split → 0.75.
 */
export function sourceConsensusMultiplier(
  agreement: Pick<SourceAgreement, "supporting" | "contradicting" | "neutral">,
  weightedTotal: number
): number {
  if (weightedTotal === 0) return 0;
  if (weightedTotal > 0 && agreement.supporting === 0) return 0;

  const netMalicious = weightedTotal > 0;
  const aligned = netMalicious ? agreement.supporting : agreement.contradicting;
  const opposed = netMalicious
    ? agreement.contradicting + agreement.neutral * getNeutralSourceOpposeWeight()
    : agreement.supporting + agreement.neutral * getNeutralSourceOpposeWeight();

  const pool = aligned + opposed;
  if (pool === 0 || aligned === 0) return 0;

  return Math.max(0, Math.min(1, aligned / pool));
}

export function applySourceConsensusToEvidenceDelta(input: {
  indicatorId: string;
  evidence: Evidence[];
  sources: Record<string, Source>;
  breakdown: AggregationBreakdown;
  coefficient: number;
}): { evidenceDelta: number; multiplier: number; agreement: SourceAgreement } {
  const agreement = computeSourceAgreement(input.indicatorId, input.evidence, input.sources);
  const { positiveTotal, negativeTotal } = directionalWeightedTotals(input.breakdown);
  const netWeighted = input.breakdown.weightedTotal;
  const maliciousShare = maliciousSourceShare(agreement);

  let evidenceDelta: number;
  let multiplier: number;

  if (netWeighted >= 0) {
    multiplier = sourceConsensusMultiplier(agreement, netWeighted);
    evidenceDelta = netWeighted * input.coefficient * multiplier;
  } else if (agreement.supporting > 0) {
    // Minority malicious voice — credit supporting evidence at source share only.
    multiplier = maliciousShare;
    evidenceDelta = positiveTotal * input.coefficient * maliciousShare;
  } else {
    multiplier = 0;
    evidenceDelta = 0;
  }

  return { evidenceDelta, multiplier, agreement };
}
