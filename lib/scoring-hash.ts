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

/** The bar at which a VirusTotal hash detection is a real malicious consensus
 *  rather than one or two aggressive/heuristic false positives. Shared by the
 *  consensus bonus and the hash critical floor so they always agree on what
 *  counts as "flagged." A benign file rarely clears both a ≥3-engine count and
 *  an ≥8% ratio; a genuinely malicious sample clears them trivially. */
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
    if (!meaningfulHashDetection(ev)) continue;
    const stats = parseVtDetectionFromClaim(ev.claimValue)!;
    const flagged = stats.malicious + stats.suspicious;
    const ratio = flagged / stats.total;
    const bonus = Math.min(750, Math.round(450 + flagged * 4 + ratio * 200));
    bestBonus = Math.max(bestBonus, bonus);
  }

  return bestBonus;
}

/**
 * True when a file hash carries a MEANINGFUL malicious AV detection (≥3 flagging
 * engines AND ≥8% of the panel, per meaningfulHashDetection) that should floor the
 * verdict to CRITICAL. Note this is the "meaningful" bar, not a full-panel
 * majority — a benign file rarely clears both thresholds, while real malware clears
 * them trivially. A hash is the malicious artifact itself — unlike an IP/domain
 * there's no shared-infrastructure ambiguity — so a genuine detection is a
 * near-certain verdict. The caller must still gate on the absence of a benign
 * ceiling and of any contradicting stance (e.g. an NSRL known-good row) — this only
 * reports the presence of a malicious detection, not the net verdict, so clean
 * files and known-good stay safe.
 */
export function hasHashCriticalConsensus(
  indicatorType: IndicatorType,
  scoringEvidence: Evidence[],
  scope: ScoringScope
): boolean {
  if (scope !== "external" || !isHashIndicatorType(indicatorType)) return false;
  return scoringEvidence.some(meaningfulHashDetection);
}
