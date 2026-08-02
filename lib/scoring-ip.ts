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

// A MODERATE independent dimension (weak-band VT, AbuseIPDB 50–74%) counts as half a
// STRONG one toward the coefficient gain: present-but-submaximal agreement corroborates
// less than a high-confidence determination, but three moderate vendors agreeing is
// still real composition. Structural weight, not searched — the SEARCHED lever is the
// per-dimension gain magnitude (ipCorroborationCoefficientGain), not what a dimension
// is worth.
const MODERATE_DIMENSION_COEFFICIENT_WEIGHT = 0.5;

/**
 * Effective independent-corroboration depth for the IP external coefficient gain.
 * Strong dimensions count 1.0 each; moderate-only dimensions count
 * MODERATE_DIMENSION_COEFFICIENT_WEIGHT each. `moderateDimensions` is moderate-OR-ABOVE
 * (it already includes the strong dims), so the moderate-only surplus is the difference.
 * A lone lead is depth 1 (or 1.5 with one moderate corroborator); depth grows SMOOTHLY
 * with each corroborating dimension — the composability the fix turns on.
 */
export function ipCorroborationDepth(
  strongDimensions: number,
  moderateDimensions: number
): number {
  const moderateOnly = Math.max(0, moderateDimensions - strongDimensions);
  return strongDimensions + MODERATE_DIMENSION_COEFFICIENT_WEIGHT * moderateOnly;
}

/**
 * Multiplicative gain on the IP external evidence coefficient from independent
 * corroboration. gain(depth) = 1 + g·max(0, depth − 1): a lone lead (depth ≤ 1) and a
 * benign indicator (depth 0) get exactly 1.0 — no lift — while each corroborating
 * dimension raises the coefficient linearly. This is what lets the base coefficient stay
 * low (lone stays low, abuseipdb100 uncut → oracle recall held) while corroborated cases
 * compose to a higher band by evidence math instead of a floor. Composable: linear, no
 * threshold step. Default gain 0 → 1.0 everywhere = byte-identical to the flat coefficient.
 */
export function ipExternalCoefficientGain(depth: number): number {
  const gainPerDim = getScoringParams().ipCorroborationCoefficientGain;
  if (gainPerDim <= 0) return 1;
  return 1 + gainPerDim * Math.max(0, depth - 1);
}

export function ipEvidenceCoefficient(
  indicatorType: IndicatorType,
  scope: ScoringScope,
  defaultCoefficient: number,
  corroborationDepth = 0
): number {
  if (scope === "external" && indicatorType === "ip") {
    return getIpExternalEvidenceCoefficient() * ipExternalCoefficientGain(corroborationDepth);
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
  context?: { attributeCorroboration?: boolean; corroborated?: boolean }
): number {
  if (scope !== "external" || indicatorType !== "ip") return 1;

  const claimText = ev.claimValue;

  if (ev.signal === "supporting" && ev.claimType === "reputation_assertion") {
    // Corroboration gate: a STRONG single-vendor row earns its full multiplier only
    // when the independent-dimension threshold is met (2 strong OR 3 moderate dims,
    // `assessCorroboration`) or structured attribution corroborates it. A lone strong
    // vendor is gated to loneStrongVendorMultiplier — the rubric's "lead, not verdict"
    // (1.3.0), expressed by composition instead of a global multiplier cut.
    const corroborated =
      (context?.corroborated ?? false) || (context?.attributeCorroboration ?? false);
    const params = getScoringParams();
    const stats = parseVtDetectionFromClaim(claimText);
    if (stats && stats.total > 0) {
      const flagged = stats.malicious + stats.suspicious;
      const ratio = flagged / stats.total;
      if (ratio >= getVtStrongMaliciousRatio()) {
        return corroborated ? params.ipStrongVtMultiplier : params.loneStrongVendorMultiplier;
      }
      // Corroborated minority VT: structured threat attribution names this IP so
      // the weak-band detection is a true positive. Requires malicious > 0.
      // Uncorroborated weak-band stays at 1 — partial lift regresses calibration
      // (stray 1–2 detections on otherwise-benign IPs).
      if (context?.attributeCorroboration && stats.malicious > 0) {
        return params.ipStrongVtMultiplier;
      }
    }
    // AbuseIPDB single-vendor gating (rubric 1.3.0, provisional):
    //  • lone SUBMAXIMAL (75–99%) → gated to loneStrongVendorMultiplier (LOW). This
    //    preserves "the 62": a strong-but-not-maxed single vendor is a lead, not a
    //    verdict.
    //  • lone MAXIMAL (100%) → NOT gated. A single vendor at maximum confidence is
    //    "investigate", not "ignore" — it reaches MEDIUM (band guaranteed by the
    //    lone-maximal reputation floor; this multiplier just doesn't cut it to 1).
    //    The rubric and the oracle track (mal_strong: confirmed-malicious lone-100
    //    IOC) agree it must still flag.
    //  • 50% tier is a weak signal (not a strong dimension) and stays ungated.
    const abuseMatch = claimText.match(/AbuseIPDB:\s*(\d+)% abuse confidence/i);
    const abusePct = abuseMatch ? Number(abuseMatch[1]) : null;
    const abuseStrength = abuseipdbMaliciousStrength(claimText);
    if (abuseStrength > 0) {
      if (abusePct !== null && abusePct >= 75 && abusePct < 100 && !corroborated) {
        return params.loneStrongVendorMultiplier;
      }
      return abuseStrength;
    }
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
