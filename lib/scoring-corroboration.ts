// Corroboration gate — counts INDEPENDENT strong malicious dimensions so the
// strong-single-vendor multiplier can be made corroboration-aware.
//
// Motivation: the rubric's judgment (corpus 1.3.0) is "single strong vendor →
// LOW; corroboration (≥2 STRONG independent dims) required for Medium+". The
// engine expressed the corroborated case only through applyIpMaliciousReputationFloor
// (a blunt IP-only 3-dim floor to HIGH), so re-fits that lowered the strong-vendor
// multipliers pushed corroborated cases BELOW the additive HIGH threshold and made
// them reach their band ONLY via that floor (1.7.0 blocker ii). This module lets the
// MULTIPLIER see how many independent dimensions agree, so a corroborated case
// reaches HIGH by evidence composition (floor reverts to a backstop) while a lone
// strong vendor is gated down toward LOW — WITHOUT a global multiplier cut that also
// under-scores the corroborated cases (1.7.0 blocker i).
//
// "Independent" = distinct VENDOR FAMILY. AbuseIPDB's own reports are heavily
// correlated automated submissions, so a 100%/200-report AbuseIPDB row is ONE
// dimension regardless of volume — the whole point of the rubric's caution.
// VirusTotal's 90+ engines are likewise ONE dimension: aggregator consensus is
// not the same as independent corroboration. This is the counter's core rule —
// weight by INDEPENDENCE DIMENSION, not by vendor/engine/report count.
//
// Two tiers per dimension (corpus 1.7.0, provisional — reasoned not measured):
//   • strong   — a high-confidence malicious determination (strong VT ratio,
//                AbuseIPDB ≥75%, GreyNoise-malicious, curated malware, GSB/OpenPhish)
//   • moderate — a present-but-submaximal malicious lean (weak-band VT detection,
//                AbuseIPDB 50–74%)
// Corroboration threshold: 2 independent STRONG dims OR 3 independent MODERATE-
// or-above dims. The 3-moderate arm exists because three independent vendors that
// each moderately agree an indicator is malicious is stronger evidence than one
// strong vendor alone — the counter previously ignored that and dropped
// syn_split_3v1 (3 malicious vendors) to a false-negative low.

import { parseVtDetectionFromClaim } from "./scoring-hash";
import { getVtStrongMaliciousRatio } from "./vt-reputation";
import { CURATED_FEED_RELIABILITY } from "./scoring-benign-consensus";
import type { Evidence, Source } from "./types";

/** The independent malicious dimensions the corroboration counter recognizes.
 *  Each family contributes AT MOST ONE to the count no matter how many rows it
 *  emits, so a single vendor's correlated bulk reports never self-corroborate. */
export type StrongDimension =
  | "vt_strong"
  | "abuseipdb_strong"
  | "greynoise_malicious"
  | "curated_malware"
  | "authoritative_verdict";

/** Confidence tier a single independent dimension reaches. */
export type DimensionTier = "strong" | "moderate";

const ABUSEIPDB_STRONG_MIN_PCT = 75;
/** AbuseIPDB 50–74% is a present-but-submaximal lean → a MODERATE dimension. */
const ABUSEIPDB_MODERATE_MIN_PCT = 50;

/** OpenPhish / Google Safe Browsing rows are dedicated MALICE VERDICTS (not
 *  aggregator consensus): inclusion IS a determination. Detected by their stamped
 *  claim text so the counter needs no source-registry lookup. */
const AUTHORITATIVE_VERDICT_RE =
  /\bOpenPhish\b|\bGoogle Safe Browsing\b|\bSafe Browsing\b/i;

function abuseConfidencePct(claimValue: string): number | null {
  const match = claimValue.match(/AbuseIPDB:\s*(\d+)% abuse confidence/i);
  return match ? Number(match[1]) : null;
}

/** Merge a newly-observed tier for a family into the map, keeping the STRONGER
 *  of the two (a family that shows both a moderate and a strong row is strong). */
function raiseTier(
  tiers: Map<StrongDimension, DimensionTier>,
  family: StrongDimension,
  tier: DimensionTier
): void {
  if (tier === "strong" || !tiers.has(family)) tiers.set(family, tier);
}

/**
 * Classify every independent malicious dimension present in `evidence` by its
 * confidence tier. Supporting rows only; a contradicting row never contributes a
 * malicious dimension. Each family appears at most once, at its strongest tier.
 */
export function collectDimensionTiers(
  evidence: Evidence[],
  sources: Record<string, Source | undefined>
): Map<StrongDimension, DimensionTier> {
  const tiers = new Map<StrongDimension, DimensionTier>();
  for (const ev of evidence) {
    if (ev.signal !== "supporting") continue;

    if (ev.claimType === "malware_association") {
      if ((sources[ev.sourceId]?.reliability ?? 0) >= CURATED_FEED_RELIABILITY) {
        raiseTier(tiers, "curated_malware", "strong");
      }
      continue;
    }

    if (ev.claimType === "greynoise_classification") {
      if (/GreyNoise:\s*malicious/i.test(ev.claimValue)) {
        raiseTier(tiers, "greynoise_malicious", "strong");
      }
      continue;
    }

    if (ev.claimType === "reputation_assertion") {
      if (AUTHORITATIVE_VERDICT_RE.test(ev.claimValue)) {
        raiseTier(tiers, "authoritative_verdict", "strong");
        continue;
      }
      const abusePct = abuseConfidencePct(ev.claimValue);
      if (abusePct !== null) {
        if (abusePct >= ABUSEIPDB_STRONG_MIN_PCT) raiseTier(tiers, "abuseipdb_strong", "strong");
        else if (abusePct >= ABUSEIPDB_MODERATE_MIN_PCT)
          raiseTier(tiers, "abuseipdb_strong", "moderate");
        continue;
      }
      const stats = parseVtDetectionFromClaim(ev.claimValue);
      if (stats && stats.total > 0) {
        const flagged = stats.malicious + stats.suspicious;
        if (flagged < 1) continue;
        const ratio = flagged / stats.total;
        raiseTier(tiers, "vt_strong", ratio >= getVtStrongMaliciousRatio() ? "strong" : "moderate");
      }
    }
  }
  return tiers;
}

/**
 * The SET of independent strong malicious dimensions present in `evidence`.
 * Back-compat wrapper over `collectDimensionTiers` (strong-tier families only).
 */
export function collectStrongDimensions(
  evidence: Evidence[],
  sources: Record<string, Source | undefined>
): Set<StrongDimension> {
  const dims = new Set<StrongDimension>();
  for (const [family, tier] of collectDimensionTiers(evidence, sources)) {
    if (tier === "strong") dims.add(family);
  }
  return dims;
}

/**
 * Corroboration count = number of independent STRONG malicious dimensions. The
 * strong-single-vendor multiplier is applied in FULL only when this is ≥ 2 (the
 * row being scored is itself one dimension, so ≥ 2 means at least one OTHER
 * independent dimension agrees). A lone strong vendor returns 1 → gated down.
 */
export function countStrongDimensions(
  evidence: Evidence[],
  sources: Record<string, Source | undefined>
): number {
  return collectStrongDimensions(evidence, sources).size;
}

export interface CorroborationAssessment {
  /** Count of independent STRONG malicious dimensions. */
  strongDimensions: number;
  /** Count of independent dimensions at MODERATE-or-above (strong dims included). */
  moderateDimensions: number;
  /** True when the evidence clears the corroboration threshold: 2 independent
   *  strong dims OR 3 independent moderate-or-above dims. */
  corroborated: boolean;
}

/** Independent-dimension corroboration assessment — the single primitive the
 *  strong-vendor gate and the corroborated-reputation floor both consume. */
export function assessCorroboration(
  evidence: Evidence[],
  sources: Record<string, Source | undefined>
): CorroborationAssessment {
  const tiers = collectDimensionTiers(evidence, sources);
  let strong = 0;
  for (const tier of tiers.values()) if (tier === "strong") strong += 1;
  const moderate = tiers.size; // moderate-or-above (every classified family)
  return {
    strongDimensions: strong,
    moderateDimensions: moderate,
    corroborated: strong >= 2 || moderate >= 3,
  };
}
