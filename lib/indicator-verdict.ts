// Indicator verdict — merge enrichment into scoring inputs and align UI presentation
// with enforcement posture (mass scanner cap, recommendation action).

import { applyEnrichmentToIndicator } from "@/lib/enrichment/apply";
import { cveEvidenceForIndicator } from "@/lib/enrichment/cve-references";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorCveSignal } from "@/lib/vulnerabilities/cve-indicator-signals";
import {
  bucketFromScore,
  bucketLabel,
  computeScoreConfidence,
  computeVerdict,
  type VerdictOptions,
} from "@/lib/scoring";
import { freshScoringClock } from "@/lib/scoring-fresh-clock";
import type { Bucket, Evidence, Indicator, Source, Verdict } from "@/lib/types";
import { hasTenantThreatSignal } from "@/lib/scoring-signals";

export function isMassScannerWithoutInternalObservation(indicator: Indicator): boolean {
  return Boolean(indicator.isMassScanner && !indicator.internalObservation);
}

/** Merge pending enrichment claims onto indicator + evidence for scoring. */
export function mergeEnrichmentForScoring(
  indicator: Indicator,
  evidence: Evidence[],
  enrichment?: EnrichmentResult | null
): { indicator: Indicator; evidence: Evidence[] } {
  // NVD / CISA KEV / EPSS evidence for vendor-surfaced CVEs (scored via the
  // vulnerability_metadata / known_exploited / exploit_probability claim weights).
  const cveEvidence = cveEvidenceForIndicator(indicator.id, enrichment?.cveReferences);

  const hasEnrichmentClaims =
    enrichment != null &&
    (enrichment.claims.length > 0 ||
      enrichment.sources.some((source) => source.claims.length > 0));
  if (!hasEnrichmentClaims) {
    return { indicator, evidence: [...evidence, ...cveEvidence] };
  }
  const applied = applyEnrichmentToIndicator(indicator, evidence, enrichment);
  return {
    indicator: applied.indicator,
    evidence: [...evidence, ...applied.newEvidence, ...cveEvidence],
  };
}

export function computeIndicatorVerdict(
  indicator: Indicator,
  evidence: Evidence[],
  sources: Record<string, Source>,
  enrichment?: EnrichmentResult | null,
  /**
   * Scoring as-of. Omit to pick the Lookup-aligned clock automatically:
   * - external (vendor-only): evidence-derived fresh clock — same operating
   *   point as Lookup's enrichmentReferenceTime, so inventory and Lookup agree
   *   on the same claim bag without wall-clock age decay.
   * - full (tenant threat signal present): fresh clock floored at wall-now so
   *   live internal telemetry still ages.
   * Pass an explicit Date only for historical replay / deterministic tests.
   */
  now?: Date,
  cveSignal?: IndicatorCveSignal | null
): Verdict {
  const merged = mergeEnrichmentForScoring(indicator, evidence, enrichment);
  const scope = hasTenantThreatSignal(merged.indicator, merged.evidence, sources)
    ? "full"
    : "external";
  const options: VerdictOptions = {
    ...(cveSignal?.scoreBonus ? { cveScoreBonus: cveSignal.scoreBonus } : {}),
    scoringScope: scope,
  };
  const asOf =
    now ??
    (scope === "external"
      ? freshScoringClock(merged.evidence)
      : freshScoringClock(merged.evidence, new Date()));
  // Shadow comparison runs inside assembleVerdict (via computeVerdict) on the
  // already-selected scoringEvidence — do not re-select here.
  return computeVerdict(merged.indicator, merged.evidence, sources, asOf, options);
}

export interface VerdictPresentation {
  score: number;
  severity: Bucket;
  bucketLabel: string;
  enforcementPosture: "allow" | "monitor" | "block";
}

/** Map raw score + indicator flags to what analysts see alongside recommendations. */
export function verdictPresentation(
  indicator: Indicator,
  verdict: Verdict,
  evidence: Evidence[] = []
): VerdictPresentation {
  const bucket = bucketFromScore(verdict.score);
  const tenantThreat = hasTenantThreatSignal(indicator, evidence);

  if (isMassScannerWithoutInternalObservation(indicator) && !tenantThreat) {
    return {
      score: verdict.score,
      severity: "low",
      bucketLabel: "Low",
      enforcementPosture: "allow",
    };
  }

  let enforcementPosture: VerdictPresentation["enforcementPosture"] = "allow";
  if (verdict.score >= 500) enforcementPosture = "block";
  else if (verdict.score >= 200 || verdict.flaggedLowConfidence) enforcementPosture = "monitor";

  return {
    score: verdict.score,
    severity: bucket,
    bucketLabel: bucketLabel(bucket),
    enforcementPosture,
  };
}

export function verdictChipPropsForIndicator(
  indicator: Indicator,
  verdict: Verdict,
  evidence: Evidence[] = []
) {
  const presentation = verdictPresentation(indicator, verdict, evidence);
  return {
    score: presentation.score,
    uncertaintyLow: verdict.uncertaintyLow,
    uncertaintyHigh: verdict.uncertaintyHigh,
    completeness: verdict.completeness,
    confidence: computeScoreConfidence(verdict),
    severity: presentation.severity,
  };
}
