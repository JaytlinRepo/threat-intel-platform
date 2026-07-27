// Senior-analyst maliciousness rubric — rule-derived expected buckets for calibration.

import { parseVtDetectionFromClaim } from "../scoring-hash";
import { detonationEvidenceGrade } from "../scoring-detonation";
import {
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
  type ScoringScope,
} from "../scoring";
import { computeSourceAgreement } from "../source-agreement";
import { hasTenantThreatSignal, filterExternalScoringEvidence } from "../scoring-signals";
import {
  ABUSEIPDB_HIGH_MIN_PCT,
  ABUSEIPDB_MODERATE_MIN_PCT,
  ABUSEIPDB_WEAK_MIN_PCT,
  VT_STRONG_DETECTION_RATIO,
} from "./rubric-research";
import type { Bucket, Evidence, Indicator, Source } from "../types";

export interface RubricExpectation {
  bucket: Bucket;
  scoreRange: [number, number];
  rationale: string;
  hardConstraints?: CalibrationCaseConstraint[];
}

export type CalibrationCaseConstraint =
  | "no_high_external"
  | "must_high_full"
  | "must_benign_external";

const BUCKET_RANGES: Record<Bucket, [number, number]> = {
  benign: [0, 0],
  unknown: [0, 50],
  low: [1, 199],
  medium: [200, 499],
  high: [500, 799],
  critical: [800, 1000],
};

function abuseipdbConfidencePct(claimValue: string): number | null {
  const match = claimValue.match(/AbuseIPDB:\s*(\d+)% abuse confidence/i);
  return match ? Number(match[1]) : null;
}

function greynoiseTone(claimValue: string): "benign" | "malicious" | "suspicious" | "unknown" | null {
  if (!/GreyNoise:/i.test(claimValue)) return null;
  if (/benign/i.test(claimValue)) return "benign";
  if (/malicious/i.test(claimValue)) return "malicious";
  if (/suspicious/i.test(claimValue)) return "suspicious";
  return "unknown";
}

function countSupportingDimensions(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source>
): number {
  const agreement = computeSourceAgreement(indicatorId, evidence, sources);
  return agreement.supporting;
}

function sourceAgreementCounts(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source>
) {
  return computeSourceAgreement(indicatorId, evidence, sources);
}

function hasStrongVtReputation(evidence: Evidence[]): boolean {
  return evidence.some((ev) => {
    if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") return false;
    const stats = parseVtDetectionFromClaim(ev.claimValue);
    if (!stats || stats.total === 0) return false;
    const flagged = stats.malicious + stats.suspicious;
    return flagged / stats.total >= VT_STRONG_DETECTION_RATIO;
  });
}

function hasWeakVtReputation(evidence: Evidence[]): boolean {
  return evidence.some((ev) => {
    if (ev.claimType !== "reputation_assertion" || ev.signal !== "supporting") return false;
    const stats = parseVtDetectionFromClaim(ev.claimValue);
    if (!stats || stats.total === 0) return false;
    const flagged = stats.malicious + stats.suspicious;
    if (flagged < 1) return false;
    return flagged / stats.total < VT_STRONG_DETECTION_RATIO;
  });
}

function hasCleanVendorConsensus(evidence: Evidence[]): boolean {
  const reputation = evidence.filter((ev) => ev.claimType === "reputation_assertion");
  const greynoise = evidence.filter((ev) => ev.claimType === "greynoise_classification");
  const contradictingRep = reputation.filter((ev) => ev.signal === "contradicting").length;
  const cleanGn = greynoise.some(
    (ev) => ev.signal === "contradicting" || greynoiseTone(ev.claimValue) === "benign"
  );
  const zeroAbuse = reputation.some((ev) => {
    const pct = abuseipdbConfidencePct(ev.claimValue);
    return pct === 0;
  });
  return contradictingRep >= 1 && (cleanGn || zeroAbuse || reputation.length === 0);
}

function maxAbuseipdbPct(evidence: Evidence[]): number {
  let best = 0;
  for (const ev of evidence) {
    const pct = abuseipdbConfidencePct(ev.claimValue);
    if (pct != null) best = Math.max(best, pct);
  }
  return best;
}

function hasCampaignOrMalwareContext(evidence: Evidence[]): boolean {
  return evidence.some(
    (ev) =>
      (ev.claimType === "campaign_association" ||
        ev.claimType === "malware_association" ||
        ev.claimType === "sandbox_detonation" ||
        ev.claimType === "yara_match") &&
      ev.signal === "supporting"
  );
}

/** Rule-derived expected bucket — mirrors senior CTI analyst weighting, not LLM output. */
export function deriveExpectedBucket(input: {
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  scope: ScoringScope;
}): RubricExpectation {
  const { indicator, evidence, sources, scope } = input;
  const scopedEvidence =
    scope === "external" ? filterExternalScoringEvidence(evidence, sources) : evidence;
  const agreement = sourceAgreementCounts(indicator.id, scopedEvidence, sources);
  const supportingSources = agreement.supporting;
  const contradictingSources = agreement.contradicting;
  const abusePct = maxAbuseipdbPct(scopedEvidence);
  const tenantThreat = hasTenantThreatSignal(indicator, scopedEvidence, sources);
  const hardConstraints: CalibrationCaseConstraint[] = [];

  if (indicator.id === "ind_009") {
    hardConstraints.push("no_high_external");
  }
  if (indicator.id === "ind_001" && scope === "full") {
    hardConstraints.push("must_high_full");
  }

  if (supportingSources >= 2 && contradictingSources >= 1 && abusePct >= ABUSEIPDB_MODERATE_MIN_PCT) {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Split vendor consensus with strong AbuseIPDB anchor",
      hardConstraints,
    };
  }

  if (scope === "external" && indicator.internalObservation && supportingSources === 0) {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "External scope hides tenant telemetry — vendor-only view is clean",
      hardConstraints,
    };
  }

  if (scope === "full" && indicator.internalObservation && tenantThreat) {
    const bucket: Bucket = supportingSources >= 3 ? "critical" : "high";
    return {
      bucket,
      scoreRange: bucket === "critical" ? [500, 1000] : [500, 799],
      rationale: "Tenant-confirmed with supporting telemetry or vendor context",
      hardConstraints,
    };
  }

  if (indicator.isMassScanner && !indicator.internalObservation && supportingSources > 0) {
    return {
      bucket: "low",
      scoreRange: [0, 350],
      rationale: "Mass-scanner / internet noise without tenant override",
      hardConstraints,
    };
  }

  if (hasCleanVendorConsensus(scopedEvidence) && supportingSources === 0) {
    hardConstraints.push("must_benign_external");
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "Multi-vendor clean consensus — no demonstrated malice",
      hardConstraints,
    };
  }

  // "The 62" (corpus changelog 2026-07-26): raw supportingSources counts a WEAK second
  // vendor (e.g. a 2% VT ratio) as a corroborating "dimension", manufacturing a false
  // Medium. Corroboration must be measured in STRONG, independent dimensions — a strong
  // single vendor plus a trace second signal is still one load-bearing dimension.
  const strongAbuse = abusePct >= ABUSEIPDB_MODERATE_MIN_PCT;
  const strongVt = hasStrongVtReputation(scopedEvidence);
  const campaignContext = hasCampaignOrMalwareContext(scopedEvidence);
  const gnMalicious = scopedEvidence.some(
    (ev) =>
      ev.claimType === "greynoise_classification" &&
      ev.signal === "supporting" &&
      greynoiseTone(ev.claimValue) === "malicious"
  );
  const strongDimensions =
    (strongAbuse ? 1 : 0) + (strongVt ? 1 : 0) + (campaignContext ? 1 : 0) + (gnMalicious ? 1 : 0);

  // Behavioral OBSERVATION is not reputation. A confirmed-malicious sandbox
  // detonation is DIRECT evidence of malicious execution (dropped payload / C2 /
  // persistence) — categorically stronger than any vendor's community opinion, so
  // it clears the reputation single-vendor rule below entirely. This mirrors the
  // engine's composable malicious-evidence floor (scoring-detonation.ts): ONE
  // independent malicious dimension → high, a SECOND independent dimension →
  // critical; a suspicious detonation is a medium-only signal. It reuses the SAME
  // reader the scorer uses (detonationEvidenceGrade) so writer/scorer/rubric never
  // drift. Justification is the analyst principle (observation ≠ reputation), not
  // "where the engine lands" — a rule written for reputation must not be applied to
  // observation, which is the trap this branch exists to avoid. Evasion-shaped
  // detonations (malicious verdict, nothing observed) grade null and fall through.
  const detGrade = detonationEvidenceGrade(indicator.type, scopedEvidence);
  if (detGrade === "malicious") {
    const secondDimension = strongAbuse || strongVt || gnMalicious;
    const bucket: Bucket = secondDimension && contradictingSources === 0 ? "critical" : "high";
    return {
      bucket,
      scoreRange: BUCKET_RANGES[bucket],
      rationale:
        secondDimension && contradictingSources === 0
          ? "Malicious detonation + a second independent malicious dimension (parity floor → critical)"
          : "Confirmed-malicious sandbox detonation — first-party behavioral proof (parity floor → high)",
      hardConstraints,
    };
  }
  if (detGrade === "suspicious") {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Suspicious sandbox detonation — behavioral signal short of confirmed malice",
      hardConstraints,
    };
  }

  if (
    (supportingSources >= 3 && contradictingSources === 0) ||
    (strongDimensions >= 2 && contradictingSources === 0) ||
    (abusePct >= 100 && supportingSources >= 1 && campaignContext)
  ) {
    const bucket: Bucket =
      abusePct >= 100 && strongDimensions >= 2 && contradictingSources === 0 ? "high" : "medium";
    return {
      bucket,
      scoreRange: BUCKET_RANGES[bucket],
      rationale: "Strong multi-source consensus (≥2 corroborating strong dimensions)",
      hardConstraints,
    };
  }

  if (strongAbuse || strongVt) {
    if (contradictingSources > 0) {
      return {
        bucket: "low",
        scoreRange: [30, 180],
        rationale: "Strong vendor signal contested by contradicting sources",
        hardConstraints,
      };
    }
    // A single strong vendor dimension with ZERO corroboration is a lead, not a Medium
    // verdict. Only a MAXIMAL AbuseIPDB community signal (100%) clears Medium on its own;
    // a lone AbuseIPDB 75–99% or a lone strong VT ratio is Low. This matches the engine's
    // deliberate retune, which lifts only 100% abuse above the Medium floor, not 75/87% —
    // the naive "single strong vendor → Medium" grid label was the labels-vs-engine gap.
    if (abusePct >= 100) {
      return {
        bucket: "medium",
        scoreRange: BUCKET_RANGES.medium,
        rationale: "Maximal single-vendor AbuseIPDB (100%) — actionable without corroboration",
        hardConstraints,
      };
    }
    return {
      bucket: "low",
      scoreRange: [40, 199],
      rationale: "Strong single vendor without corroboration (AbuseIPDB 75–99% or lone VT ≥15%)",
      hardConstraints,
    };
  }

  if (supportingSources >= 2) {
    return {
      bucket: "low",
      scoreRange: [30, 180],
      rationale: "Moderate multi-source without strong single-vendor threshold",
      hardConstraints,
    };
  }

  if (hasWeakVtReputation(scopedEvidence) || (abusePct >= ABUSEIPDB_WEAK_MIN_PCT && abusePct < ABUSEIPDB_MODERATE_MIN_PCT) || supportingSources === 1) {
    return {
      bucket: "low",
      scoreRange: [40, 180],
      rationale: "Weak dissent or single low-confidence supporting source",
      hardConstraints,
    };
  }

  if (supportingSources === 0) {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "No supporting vendor direction",
      hardConstraints,
    };
  }

  return {
    bucket: "low",
    scoreRange: BUCKET_RANGES.low,
    rationale: "Residue low-confidence context",
    hardConstraints,
  };
}

export function bucketScoreRange(bucket: Bucket): [number, number] {
  return BUCKET_RANGES[bucket];
}

export function scoreInBucket(score: number, bucket: Bucket): boolean {
  const [min, max] = BUCKET_RANGES[bucket];
  if (bucket === "benign") return score === 0;
  return score >= min && score <= max;
}

export { SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH, SCORE_FLOOR_CRITICAL };

/** Explicit tier lookup for synthetic IP matrix cases (abuse × VT × GreyNoise grid). */
export function deriveMatrixExpectedBucket(input: {
  abusePct: number;
  vtMalicious: number;
  vtSuspicious: number;
  vtTotal: number;
  gnTone: "benign" | "unknown" | "suspicious" | "malicious";
  scope: ScoringScope;
  internalObservation?: boolean;
}): RubricExpectation {
  const vtFlagged = input.vtMalicious + input.vtSuspicious;
  const vtRatio = input.vtTotal > 0 ? vtFlagged / input.vtTotal : 0;
  const strongVt = vtRatio >= VT_STRONG_DETECTION_RATIO;
  const weakVt = vtFlagged > 0 && !strongVt;

  if (input.scope === "full" && input.internalObservation) {
    return {
      bucket: "high",
      scoreRange: [500, 799],
      rationale: "Tenant-internal matrix variant",
    };
  }

  if (input.abusePct === 0 && vtFlagged === 0 && input.gnTone === "benign") {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "Matrix: clean benign consensus",
    };
  }

  if (input.abusePct === 0 && vtFlagged === 0 && (input.gnTone === "benign" || input.gnTone === "unknown")) {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "Matrix: clean vendor consensus",
    };
  }

  if (input.gnTone === "benign" && input.abusePct < 15 && !strongVt) {
    return {
      bucket: "low",
      scoreRange: [1, 80],
      rationale: "Matrix: RIOT/benign noise with minimal abuse",
    };
  }

  if (input.gnTone === "benign" && input.abusePct < 40 && !strongVt) {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "Matrix: RIOT/benign noise without abuse",
    };
  }

  if (input.abusePct >= ABUSEIPDB_HIGH_MIN_PCT && input.gnTone === "malicious" && strongVt) {
    return {
      bucket: "high",
      scoreRange: BUCKET_RANGES.high,
      rationale: "Matrix: high abuse + malicious GN + strong VT corroboration",
    };
  }

  if (input.abusePct >= 100 && input.gnTone === "malicious") {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: maximum abuse with malicious GN — single-dimension spike",
    };
  }

  if (input.abusePct >= ABUSEIPDB_HIGH_MIN_PCT && input.gnTone === "malicious") {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: strong AbuseIPDB without benign GN override",
    };
  }

  if (strongVt && input.abusePct >= 55 && input.gnTone !== "benign") {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: strong VT with corroborating abuse",
    };
  }

  if (strongVt && input.abusePct >= 15 && input.gnTone !== "benign") {
    // "The 62": strong VT ratio with only weak/moderate abuse (15–54%) is a single
    // load-bearing dimension, not corroboration — the ≥55% corroboration case is
    // handled above. Lone strong VT is a Low lead, not a Medium verdict.
    return {
      bucket: "low",
      scoreRange: [40, 199],
      rationale: "Matrix: lone strong VT ratio without corroborating abuse",
    };
  }

  if (input.gnTone === "benign" && input.abusePct === 0 && !strongVt) {
    return {
      bucket: "benign",
      scoreRange: [0, 0],
      rationale: "Matrix: benign GN with clean abuse and no strong VT",
    };
  }

  if (input.abusePct >= ABUSEIPDB_MODERATE_MIN_PCT && input.gnTone !== "benign") {
    // "The 62": a lone AbuseIPDB signal (VT not strong, GN not malicious — those
    // corroborated cases are handled above) is a single strong dimension. Only a
    // MAXIMAL AbuseIPDB 100% clears Medium on its own (matching the engine's retune,
    // which lifts 100% to ~207 but leaves 75/87% below the floor); 75–99% is a Low
    // lead pending corroboration.
    if (input.abusePct >= 100) {
      return {
        bucket: "medium",
        scoreRange: BUCKET_RANGES.medium,
        rationale: "Matrix: maximal AbuseIPDB (100%) without corroboration",
      };
    }
    return {
      bucket: "low",
      scoreRange: [40, 199],
      rationale: "Matrix: lone AbuseIPDB 75–99% without corroboration",
    };
  }

  if (weakVt || (input.abusePct >= ABUSEIPDB_WEAK_MIN_PCT && input.abusePct < ABUSEIPDB_MODERATE_MIN_PCT) || input.gnTone === "suspicious") {
    return {
      bucket: "low",
      scoreRange: [20, 180],
      rationale: "Matrix: weak dissent or partial vendor signal",
    };
  }

  if (input.gnTone === "malicious" && input.abusePct >= 40) {
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: GN malicious with supporting abuse",
    };
  }

  return {
    bucket: "low",
    scoreRange: BUCKET_RANGES.low,
    rationale: "Matrix: residual low-confidence",
  };
}
