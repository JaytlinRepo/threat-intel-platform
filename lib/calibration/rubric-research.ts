// Research-backed maliciousness signal tiers for calibration ground truth.
// Sources: platform plan (senior-analyst rubric), AbuseIPDB confidence bands,
// VirusTotal detection-ratio practice, GreyNoise RIOT/noise taxonomy, tenant-IR
// precedence (internal telemetry > vendor enrichment in full scope).

import type { Bucket } from "../types";

/** Closed vocabulary — each tier maps to observable vendor + tenant inputs. */
export type RubricSignalTier =
  | "benign_clean_consensus"
  | "noise_mass_scanner"
  | "weak_vt_dissent"
  | "moderate_single_vendor"
  | "strong_multi_source"
  | "tenant_confirmed"
  | "known_false_positive";

export interface RubricTierDefinition {
  id: RubricSignalTier;
  label: string;
  /** Observable inputs an analyst would cite. */
  observables: string[];
  /** Expected bucket in external (vendor-only) scope. */
  externalBucket: Bucket;
  /** Expected bucket in full tenant scope when tier applies. */
  fullBucket: Bucket;
  scoreRangeExternal: [number, number];
  scoreRangeFull: [number, number];
  researchNotes: string;
}

/** VT engine ratio at/above which analysts treat AV consensus as decisive (≈15%). */
export const VT_STRONG_DETECTION_RATIO = 0.15;

/** Weak dissent band — partial credit, never medium without corroboration. */
export const VT_WEAK_DISSENT_MAX_RATIO = 0.15;

/** AbuseIPDB community confidence bands (aligned with vendor UI tiers). */
export const ABUSEIPDB_MODERATE_MIN_PCT = 75;
export const ABUSEIPDB_HIGH_MIN_PCT = 90;
export const ABUSEIPDB_WEAK_MIN_PCT = 40;

/** Mass-scanner ceiling — relevance-over-volume (decisions §2.7). */
export const MASS_SCANNER_SCORE_CEILING = 350;

/**
 * Senior-analyst tier catalog — ground truth for calibration labeling.
 * Order is precedence-high → low when multiple signals coexist.
 */
export const RUBRIC_SIGNAL_TIERS: RubricTierDefinition[] = [
  {
    id: "known_false_positive",
    label: "Known benign false positive",
    observables: [
      "Historic disposition false_positive",
      "High vendor score without tenant corroboration",
      "External scope only",
    ],
    externalBucket: "low",
    fullBucket: "medium",
    scoreRangeExternal: [1, 199],
    scoreRangeFull: [200, 499],
    researchNotes:
      "FP anchors must not read High on vendor-only view; tenant context may reopen investigation.",
  },
  {
    id: "tenant_confirmed",
    label: "Tenant-confirmed threat",
    observables: [
      "internalObservation flag",
      "network_telemetry or sigma_match supporting",
      "Optional vendor campaign_association",
    ],
    externalBucket: "benign",
    fullBucket: "high",
    scoreRangeExternal: [0, 0],
    scoreRangeFull: [500, 1000],
    researchNotes:
      "IR practice: internal encounter outweighs stale vendor clean signals in full scope.",
  },
  {
    id: "strong_multi_source",
    label: "Strong multi-source consensus",
    observables: [
      "≥3 independent supporting dimensions OR",
      "≥2 supporting + campaign/malware context OR",
      "100% AbuseIPDB + strong VT + non-benign GN",
    ],
    externalBucket: "high",
    fullBucket: "critical",
    scoreRangeExternal: [500, 799],
    scoreRangeFull: [800, 1000],
    researchNotes:
      "Convergent vendors across ≥2 STRONG independent dimensions warrant High+. A " +
      "single-dimension spike is NOT Medium-by-default (corpus 1.3.0): it is a Low lead " +
      "unless the one dimension is a maximal AbuseIPDB 100%.",
  },
  {
    id: "moderate_single_vendor",
    label: "Single-vendor lead (not a verdict)",
    observables: [
      "Exactly one strong dimension: AbuseIPDB 75–99% XOR VT ratio ≥15%",
      "No second STRONG corroborating dimension (a weak 2% VT does not count)",
      "No benign GreyNoise RIOT override",
    ],
    // corpus 1.3.0 "the 62": a lone strong vendor with zero corroboration is a Low
    // lead, not a Medium verdict — matching the engine, which scores it ~143–151
    // (below the 200 floor). The MAXIMAL AbuseIPDB 100% case is the sole single-vendor
    // exception that clears Medium (engine lifts it to ~207) and is tracked separately.
    externalBucket: "low",
    fullBucket: "low",
    scoreRangeExternal: [40, 199],
    scoreRangeFull: [40, 199],
    researchNotes:
      "Single strong vendor is actionable but insufficient for Medium without a second " +
      "strong corroborating dimension. Only a maximal AbuseIPDB 100% clears Medium alone.",
  },
  {
    id: "weak_vt_dissent",
    label: "Weak VT dissent",
    observables: [
      "VT 1–14% engine detections",
      "No AbuseIPDB ≥75%",
      "No tenant telemetry",
    ],
    externalBucket: "low",
    fullBucket: "low",
    scoreRangeExternal: [40, 180],
    scoreRangeFull: [40, 180],
    researchNotes:
      "Partial AV dissent earns Low partial credit — not Benign (dissent exists) nor Medium (no consensus).",
  },
  {
    id: "noise_mass_scanner",
    label: "Internet noise / mass scanner",
    observables: ["isMassScanner", "GreyNoise benign/unknown", "No tenant observation"],
    externalBucket: "low",
    fullBucket: "low",
    scoreRangeExternal: [0, MASS_SCANNER_SCORE_CEILING],
    scoreRangeFull: [0, MASS_SCANNER_SCORE_CEILING],
    researchNotes: "Background noise capped; internal observation lifts ceiling in full scope.",
  },
  {
    id: "benign_clean_consensus",
    label: "Benign clean consensus",
    observables: [
      "VT 0 detections",
      "AbuseIPDB 0%",
      "GreyNoise benign RIOT or unknown noise",
      "No supporting direction",
    ],
    externalBucket: "benign",
    fullBucket: "benign",
    scoreRangeExternal: [0, 0],
    scoreRangeFull: [0, 0],
    researchNotes: "Absence of demonstrated malice — score 0, not neutral suspicion.",
  },
];

export function tierById(id: RubricSignalTier): RubricTierDefinition {
  const tier = RUBRIC_SIGNAL_TIERS.find((entry) => entry.id === id);
  if (!tier) throw new Error(`Unknown rubric tier: ${id}`);
  return tier;
}
