// Hash-specific scoring policy — vendor AV consensus is the primary external signal
// for file hashes; sandbox/yara expectations apply to full tenant scoring only.

import { getScoringParams } from "./scoring-params";
import type { ClaimType, Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

export function getHashExternalEvidenceCoefficient(): number {
  return getScoringParams().hashExternalCoefficient;
}

export function getHashReputationWeightMultiplier(): number {
  return getScoringParams().hashReputationMultiplier;
}

/** @deprecated Use getHashExternalEvidenceCoefficient — kept for test imports. */
export const HASH_EXTERNAL_EVIDENCE_COEFFICIENT = getScoringParams().hashExternalCoefficient;
/** @deprecated Use getHashReputationWeightMultiplier — kept for test imports. */
export const HASH_REPUTATION_WEIGHT_MULTIPLIER = getScoringParams().hashReputationMultiplier;

export function isHashIndicatorType(type: IndicatorType): boolean {
  return type === "hash_sha256" || type === "hash_md5";
}

/** External completeness schema for hashes — reputation is the enrichment baseline. */
export const HASH_EXTERNAL_EXPECTED_EVIDENCE: ClaimType[] = ["reputation_assertion"];

export function hashEvidenceCoefficient(
  indicatorType: IndicatorType,
  scope: ScoringScope,
  defaultCoefficient: number
): number {
  if (scope === "external" && isHashIndicatorType(indicatorType)) {
    return getHashExternalEvidenceCoefficient();
  }
  return defaultCoefficient;
}

export function hashReputationWeightMultiplier(
  indicatorType: IndicatorType,
  ev: Evidence,
  scope: ScoringScope
): number {
  if (scope !== "external" || !isHashIndicatorType(indicatorType)) return 1;
  if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") return 1;
  return getHashReputationWeightMultiplier();
}

export interface VtDetectionStats {
  malicious: number;
  suspicious: number;
  total: number;
}

/** Parse engine counts from VirusTotal reputation claim summaries. */
export function parseVtDetectionFromClaim(claimValue: string): VtDetectionStats | null {
  const engineMatch = claimValue.match(
    /VirusTotal:\s*(\d+)\s*malicious\s*·\s*(\d+)\s*suspicious\s*·\s*(\d+)\s*harmless\s*\((\d+)\s*engines\)/i
  );
  if (engineMatch) {
    return {
      malicious: Number(engineMatch[1]),
      suspicious: Number(engineMatch[2]),
      total: Number(engineMatch[4]),
    };
  }

  const slashMatch = claimValue.match(/VirusTotal:\s*(\d+)\/(\d+)\s*malicious/i);
  if (slashMatch) {
    const malicious = Number(slashMatch[1]);
    const total = Number(slashMatch[2]);
    return { malicious, suspicious: 0, total };
  }

  return null;
}

/**
 * Assembly bonus when a hash has strong vendor AV consensus — hashes are treated
 * as high-stakes IOCs and a lone VirusTotal pull should move the needle.
 */
export function hashVendorConsensusBonus(
  indicatorType: IndicatorType,
  scoringEvidence: Evidence[],
  scope: ScoringScope
): number {
  if (scope !== "external" || !isHashIndicatorType(indicatorType)) return 0;

  let bestBonus = 0;
  for (const ev of scoringEvidence) {
    if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") continue;
    const stats = parseVtDetectionFromClaim(ev.claimValue);
    if (!stats || stats.total === 0) continue;

    const flagged = stats.malicious + stats.suspicious;
    const ratio = flagged / stats.total;
    if (flagged < 3 || ratio < 0.08) continue;

    const bonus = Math.min(750, Math.round(450 + flagged * 4 + ratio * 200));
    bestBonus = Math.max(bestBonus, bonus);
  }

  return bestBonus;
}
