// IP-specific scoring — vendor reputation consensus in Layer 1 (mirrors hash policy).

import { getScoringParams } from "./scoring-params";
import { parseVtDetectionFromClaim } from "./scoring-hash";
import { getVtStrongMaliciousRatio } from "./vt-reputation";
import {
  ACTIVITY_LABELS,
  FAILED_DISPOSITION_PHRASE,
  LOW_IMPACT_WHEN_BLOCKED_TYPES,
  MID_IMPACT_WHEN_BLOCKED_TYPES,
  type AbuseIPDBActivityType,
} from "./connectors/abuseipdb-activity";
import type { Evidence, IndicatorType } from "./types";
import type { ScoringScope } from "./scoring";

export function getIpExternalEvidenceCoefficient(): number {
  return getScoringParams().ipExternalCoefficient;
}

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

// Activity labels that must NOT appear for the failed-disposition dampener to
// fire — a failed exploit / web-app / C2 / DoS attempt is a different severity
// class than blocked brute-force or scanning.
const DISALLOWED_DAMPENER_LABELS: readonly string[] = (
  Object.keys(ACTIVITY_LABELS) as AbuseIPDBActivityType[]
)
  .filter((type) => !LOW_IMPACT_WHEN_BLOCKED_TYPES.has(type))
  .map((type) => ACTIVITY_LABELS[type].toLowerCase());

/**
 * True when an AbuseIPDB reputation claim's identified activity is DOMINATED by
 * brute-force / scanning that is being blocked/failing (per the report-comment
 * classifier). Reads the disposition phrase the connector stamps into the claim
 * summary (see CONTRACT in connectors/abuseipdb-activity.ts). Used by the verdict
 * assembler to dampen — not cap — the score: the IP is still malicious infra, but
 * failed low-impact activity shouldn't read as critical.
 */
export function abuseipdbFailedBlockedBruteforce(claimValue: string): boolean {
  if (!/AbuseIPDB:\s*\d+% abuse confidence/i.test(claimValue)) return false;
  const text = claimValue.toLowerCase();
  if (!text.includes(FAILED_DISPOSITION_PHRASE.toLowerCase())) return false;
  return !DISALLOWED_DAMPENER_LABELS.some((label) => text.includes(label));
}

// Display labels for the MID-impact tier (failed web-app / exploit attempts).
const MID_IMPACT_LABELS: readonly string[] = Array.from(MID_IMPACT_WHEN_BLOCKED_TYPES).map(
  (type) => ACTIVITY_LABELS[type].toLowerCase()
);

// Labels that veto ANY dampener — activity that is impactful even when framed as an
// "attempt" (C2 beacon, reflected/amplified DoS, malware delivery, spam, open proxy).
// These are the types in neither the LOW nor the MID blocked-impact sets.
const SEVERE_DAMPENER_LABELS: readonly string[] = (
  Object.keys(ACTIVITY_LABELS) as AbuseIPDBActivityType[]
)
  .filter(
    (type) =>
      !LOW_IMPACT_WHEN_BLOCKED_TYPES.has(type) && !MID_IMPACT_WHEN_BLOCKED_TYPES.has(type)
  )
  .map((type) => ACTIVITY_LABELS[type].toLowerCase());

/**
 * True when an AbuseIPDB reputation claim's blocked/failing activity includes a
 * MID-impact class (web-app attack / exploit attempt) with no severe class present.
 * A failed SQLi or exploit probe is a higher severity than a bounced SSH login, so
 * it earns a *milder* dampener than `abuseipdbFailedBlockedBruteforce` — but a maxed
 * critical score for reports that all read "failed/blocked" still overstates it.
 * Mutually exclusive with the brute-force predicate by construction (that one bails
 * the moment any non-low label — including these mid labels — appears).
 */
export function abuseipdbFailedBlockedMidImpact(claimValue: string): boolean {
  if (!/AbuseIPDB:\s*\d+% abuse confidence/i.test(claimValue)) return false;
  const text = claimValue.toLowerCase();
  if (!text.includes(FAILED_DISPOSITION_PHRASE.toLowerCase())) return false;
  if (SEVERE_DAMPENER_LABELS.some((label) => text.includes(label))) return false;
  return MID_IMPACT_LABELS.some((label) => text.includes(label));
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
  context?: { attributeCorroboration?: boolean }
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
      // Corroborated minority VT: structured threat attribution names this IP so
      // the weak-band detection is a true positive. Requires malicious > 0.
      // Uncorroborated weak-band stays at 1 — partial lift regresses calibration
      // (stray 1–2 detections on otherwise-benign IPs).
      if (context?.attributeCorroboration && stats.malicious > 0) {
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
