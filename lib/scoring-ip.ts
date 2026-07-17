// IP-specific scoring — vendor reputation consensus in Layer 1 (mirrors hash policy).

import { getScoringParams } from "./scoring-params";
import { parseVtDetectionFromClaim } from "./scoring-hash";
import { getVtStrongMaliciousRatio } from "./vt-reputation";
import type { Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

export function getIpExternalEvidenceCoefficient(): number {
  return getScoringParams().ipExternalCoefficient;
}

/** @deprecated Use getIpExternalEvidenceCoefficient */
export const IP_EXTERNAL_EVIDENCE_COEFFICIENT = getScoringParams().ipExternalCoefficient;

const REPUTATION_CONSENSUS_DECAY = 0.75;

export function ipEvidenceCoefficient(
  indicatorType: IndicatorType,
  scope: ScoringScope,
  defaultCoefficient: number
): number {
  if (scope === "external" && indicatorType === "ip") {
    return getIpExternalEvidenceCoefficient();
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

function abuseipdbMaliciousStrength(claimValue: string): number {
  const params = getScoringParams();
  const match = claimValue.match(/AbuseIPDB:\s*(\d+)% abuse confidence/i);
  if (!match) return 0;
  const pct = Number(match[1]);
  if (pct >= 100) return params.abuseipdb100Multiplier;
  if (pct >= 75) return params.abuseipdb75Multiplier;
  if (pct >= 50) return params.abuseipdb50Multiplier;
  return 0;
}

/**
 * Layer-1 weight boost when vendor reputation claims carry strong clean consensus.
 * Symmetric to hashReputationWeightMultiplier for malicious engine counts.
 */
export function ipReputationWeightMultiplier(
  indicatorType: IndicatorType,
  ev: Evidence,
  scope: ScoringScope,
  context?: { curatedMalwareAttribution?: boolean }
): number {
  if (scope !== "external" || indicatorType !== "ip") return 1;

  const claimText = ev.claimValue;

  if (ev.signal === "supporting" && ev.claimType === "reputation_assertion") {
    const stats = parseVtDetectionFromClaim(claimText);
    if (stats && stats.total > 0) {
      const flagged = stats.malicious + stats.suspicious;
      const ratio = flagged / stats.total;
      if (ratio >= getVtStrongMaliciousRatio()) {
        return getScoringParams().ipStrongVtMultiplier;
      }
      // Corroborated minority VT: an independent curated feed names this IP an
      // active C2 / malware family, so the weak-band detection is a true positive,
      // not noise. Real VT rarely nears full-panel consensus, so 10-13/91 malicious
      // WITH corroboration warrants the strong multiplier.
      if (context?.curatedMalwareAttribution && stats.malicious > 0) {
        return getScoringParams().ipStrongVtMultiplier;
      }
    }
    const abuseStrength = abuseipdbMaliciousStrength(claimText);
    if (abuseStrength > 0) return abuseStrength;
    return 1;
  }

  if (ev.signal !== "contradicting") return 1;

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
