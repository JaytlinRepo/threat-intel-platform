import type { ScoringScope } from "../scoring";
import type { Bucket, Evidence, Indicator, Source } from "../types";

export interface CalibrationCase {
  id: string;
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  scope: ScoringScope;
  expectedBucket: Bucket;
  expectedScoreRange?: [number, number];
  rationale: string;
  /** Hard constraints checked even when bucket matches. */
  hardConstraints?: Array<
    | "no_high_external"
    | "must_high_full"
    | "must_benign_external"
    // Oracle-truth direction (binary), used by the oracle-anchored real-data track:
    | "must_not_low_external" // oracle-confirmed-malicious → must be flagged (medium+)
    | "must_low_external" // oracle-confirmed-benign → must NOT be flagged (< medium)
  >;
}

export interface CalibrationEvaluationResult {
  caseId: string;
  expectedBucket: Bucket;
  actualBucket: Bucket;
  score: number;
  bucketMatch: boolean;
  rangeMatch: boolean;
  hardConstraintViolations: string[];
  rationale: string;
}

export interface CalibrationMetrics {
  total: number;
  bucketAccuracy: number;
  rangeAccuracy: number;
  hardConstraintViolations: number;
  confusion: Partial<Record<Bucket, Partial<Record<Bucket, number>>>>;
  disagreements: CalibrationEvaluationResult[];
}
