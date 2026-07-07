// IP-specific scoring — vendor reputation consensus in Layer 1 (mirrors hash policy).

import { parseVtDetectionFromClaim } from "./scoring-hash";
import type { Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

/** External IP enrichment is reputation-first — map evidence delta slightly stronger than generic IOCs. */
export const IP_EXTERNAL_EVIDENCE_COEFFICIENT = 8;

const REPUTATION_CONSENSUS_DECAY = 0.75;

export function ipEvidenceCoefficient(
  indicatorType: IndicatorType,
  scope: ScoringScope,
  defaultCoefficient: number
): number {
  if (scope === "external" && indicatorType === "ip") {
    return IP_EXTERNAL_EVIDENCE_COEFFICIENT;
  }
  return defaultCoefficient;
}

function cleanVtConsensusStrength(claimValue: string): number {
  const stats = parseVtDetectionFromClaim(claimValue);
  if (!stats || stats.malicious > 0 || stats.suspicious > 0 || stats.total < 5) return 0;
  return 1 - Math.pow(REPUTATION_CONSENSUS_DECAY, stats.total);
}

function greynoiseLowRiskStrength(claimValue: string): number {
  if (/GreyNoise:.*benign/i.test(claimValue)) return 1;
  if (/GreyNoise:.*unknown/i.test(claimValue) && /internet noise/i.test(claimValue)) return 0.55;
  return 0;
}

/**
 * Layer-1 weight boost when vendor reputation claims carry strong clean consensus.
 * Symmetric to hashReputationWeightMultiplier for malicious engine counts.
 */
export function ipReputationWeightMultiplier(
  indicatorType: IndicatorType,
  ev: Evidence,
  scope: ScoringScope
): number {
  if (scope !== "external" || indicatorType !== "ip" || ev.signal !== "contradicting") return 1;

  const claimText = ev.claimValue;

  if (ev.claimType === "reputation_assertion") {
    const vtConsensus = cleanVtConsensusStrength(claimText);
    if (vtConsensus > 0) {
      return 1 + Math.min(1.35, vtConsensus * 1.5);
    }
    if (/AbuseIPDB:\s*0% abuse confidence/i.test(claimText)) {
      return 1.85;
    }
  }

  if (ev.claimType === "greynoise_classification") {
    const strength = greynoiseLowRiskStrength(claimText);
    if (strength >= 1) return 2;
    if (strength > 0) return 1.45;
  }

  return 1;
}
