import type { ScoringScope } from "../scoring";
import type { Bucket, Evidence, Indicator, Source } from "../types";

/**
 * Where a case's `expectedBucket` LABEL came from. This is the single most
 * important interpretive field on a calibration case: it decides whether a
 * gate diff is "the engine disagrees with reality" (a regression) or "the
 * engine disagrees with a hand-authored opinion" (possibly the opinion is what
 * should change). See lib/calibration/oracle-anchored-corpus.ts for why the
 * observed track is kept separate from the rubric gate.
 *
 *  - "rubric":         expectedBucket derived by the hand-authored analyst
 *                      rubric (analyst-rubric.ts). JUDGMENT about what the band
 *                      ought to be — NOT an observed outcome. The rubric shares
 *                      thresholds with the scoring engine, so agreement here is
 *                      near-consanguinity, not accuracy.
 *  - "rubric_override": expectedBucket hand-set to a fixed value, overriding the
 *                      rubric (e.g. a hash strong-VT case pinned to `critical`).
 *                      These are the cases most likely to have been reverse-
 *                      engineered from a mechanism the engine currently ships —
 *                      a diff against one is NOT prima facie a regression.
 *  - "oracle_observed": labeled by a held-out oracle feed (abuse.ch / MalwareBazaar
 *                      / URLhaus = malicious; top-lists = benign). REAL observed
 *                      disposition. Real Workbench resolutions should supersede
 *                      rubric labels rather than average with them.
 */
export type LabelProvenance = "rubric" | "rubric_override" | "oracle_observed";

export interface CalibrationCase {
  id: string;
  indicator: Indicator;
  evidence: Evidence[];
  sources: Record<string, Source>;
  scope: ScoringScope;
  expectedBucket: Bucket;
  expectedScoreRange?: [number, number];
  /** Provenance of `expectedBucket`. Absent ⇒ treat as "rubric" (legacy JSON
   *  snapshots predate the field; loaders stamp it explicitly). */
  labelProvenance?: LabelProvenance;
  rationale: string;
  /** Hard constraints checked even when bucket matches. */
  hardConstraints?: Array<
    | "no_high_external"
    | "must_high_full"
    // External-scope corroborated-malicious floor: a case that MUST reach the high
    // band (score ≥ 500). Used by the IP composable-reputation-floor regression
    // guard — bucket-match alone can't catch a silent floor removal (a fin7 case
    // reverts high→medium ≈432, still ≥ the medium floor, so must_not_low wouldn't
    // fire). This constraint fails hard if the floor stops lifting the case.
    | "must_high_external"
    | "must_benign_external"
    // Oracle-truth direction (binary), used by the oracle-anchored real-data track:
    | "must_not_low_external" // oracle-confirmed-malicious → must be flagged (medium+)
    | "must_low_external" // oracle-confirmed-benign → must NOT be flagged (< medium)
    // Observed dual-use-infra ceiling guard (Tor-exit corroboration-depth track):
    // shared infrastructure that legitimately reaches the HIGH band must NEVER be
    // pushed into CRITICAL by corroboration depth. Score must stay < CRITICAL.
    | "must_not_critical_external"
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
  /** How many cases carry each label provenance. The share of "oracle_observed"
   *  is the only part of bucketAccuracy that measures agreement with REALITY;
   *  the rest measures agreement with the analyst rubric. */
  provenanceMix: Record<LabelProvenance, number>;
}
