// Senior-analyst maliciousness rubric — rule-derived expected buckets for calibration.

import { parseVtDetectionFromClaim } from "../scoring-hash";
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

  if (
    (supportingSources >= 3 && contradictingSources === 0) ||
    (supportingSources >= 2 && abusePct >= ABUSEIPDB_MODERATE_MIN_PCT && contradictingSources === 0) ||
    (supportingSources >= 2 && hasStrongVtReputation(scopedEvidence) && contradictingSources === 0) ||
    (abusePct >= 100 && supportingSources >= 1 && hasCampaignOrMalwareContext(scopedEvidence))
  ) {
    const bucket: Bucket =
      abusePct >= 100 && supportingSources >= 2 && contradictingSources === 0 ? "high" : "medium";
    return {
      bucket,
      scoreRange: BUCKET_RANGES[bucket],
      rationale: "Strong multi-source or high-confidence abuse consensus",
      hardConstraints,
    };
  }

  if (abusePct >= ABUSEIPDB_MODERATE_MIN_PCT || hasStrongVtReputation(scopedEvidence)) {
    if (contradictingSources > 0) {
      return {
        bucket: "low",
        scoreRange: [30, 180],
        rationale: "Strong vendor signal contested by contradicting sources",
        hardConstraints,
      };
    }
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Strong single vendor signal (AbuseIPDB ≥75% or VT ≥15%)",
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
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: strong VT ratio",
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
    return {
      bucket: "medium",
      scoreRange: BUCKET_RANGES.medium,
      rationale: "Matrix: AbuseIPDB ≥75% without benign GN override",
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
