// Hash-specific scoring policy — vendor AV consensus is the primary external signal
// for file hashes; sandbox/yara expectations apply to full tenant scoring only.

import { getScoringParams } from "./scoring-params";
import { parseVtAnalysisStatsFromClaim } from "./vt-reputation";
import type { ClaimType, Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

export function getHashExternalEvidenceCoefficient(): number {
  return getScoringParams().hashExternalCoefficient;
}

export function getHashReputationWeightMultiplier(): number {
  return getScoringParams().hashReputationMultiplier;
}

export function isHashIndicatorType(type: IndicatorType): boolean {
  return type === "hash_sha256" || type === "hash_md5";
}

/** External completeness schema for hashes. Reputation (VirusTotal AV consensus)
 *  is the enrichment baseline; a sandbox detonation is the second expected
 *  dimension. Listing it here means a hash with ONLY a VT pull reads as
 *  incomplete (completeness 0.5), so the engine can express uncertainty on a
 *  hash it hasn't seen detonated — reputation alone is no longer treated as
 *  complete knowledge. Score-neutral (completeness drives confidence/uncertainty,
 *  not the raw score). */
export const HASH_EXTERNAL_EXPECTED_EVIDENCE: ClaimType[] = [
  "reputation_assertion",
  "sandbox_detonation",
];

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
  const stats = parseVtAnalysisStatsFromClaim(claimValue);
  if (!stats) return null;
  return {
    malicious: stats.malicious,
    suspicious: stats.suspicious,
    total: stats.malicious + stats.suspicious + stats.harmless + stats.undetected,
  };
}

/** The bar at which a VirusTotal hash detection is a real malicious consensus
 *  rather than one or two aggressive/heuristic false positives. A benign file
 *  rarely clears both a ≥3-engine count and an ≥8% ratio; a genuinely malicious
 *  sample clears them trivially. This is the "av_consensus" dimension of the
 *  composable malicious-evidence floor (scoring-assembly-adjustments.ts) — one
 *  meaningful VT detection is one INDEPENDENT corroborating dimension, at parity
 *  with a malicious sandbox detonation. Thin/heuristic VT below this bar does NOT
 *  corroborate. */
const HASH_MEANINGFUL_MIN_ENGINES = 3;
const HASH_MEANINGFUL_MIN_RATIO = 0.08;

/** True when this evidence row is a meaningful malicious VT hash detection. */
export function meaningfulHashDetection(ev: Evidence): boolean {
  if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") return false;
  const stats = parseVtDetectionFromClaim(ev.claimValue);
  if (!stats || stats.total === 0) return false;
  const flagged = stats.malicious + stats.suspicious;
  const ratio = flagged / stats.total;
  return flagged >= HASH_MEANINGFUL_MIN_ENGINES && ratio >= HASH_MEANINGFUL_MIN_RATIO;
}

/** True when any row on this hash is a meaningful VT detection — the presence of
 *  the AV-consensus dimension for the composable malicious-evidence floor. Only
 *  hashes in external scope; the caller still gates on benign ceiling / no
 *  contradiction so clean files and NSRL known-good stay safe. */
export function hasMeaningfulHashDetection(
  indicatorType: IndicatorType,
  scoringEvidence: Evidence[],
  scope: ScoringScope
): boolean {
  if (scope !== "external" || !isHashIndicatorType(indicatorType)) return false;
  return scoringEvidence.some(meaningfulHashDetection);
}
