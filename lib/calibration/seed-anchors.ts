// Seed indicator anchors — handcrafted + expanded demo indicators as calibration cases.

import { seedEvidence, seedIndicators, seedSources } from "../seed";
import { SEED_EXPANDED_EVIDENCE, SEED_EXPANDED_INDICATORS } from "../seed-expanded";
import { deriveExpectedBucket } from "./analyst-rubric";
import type { CalibrationCase } from "./types";
import type { ScoringScope } from "../scoring";

const demoSeedIndicators = [...seedIndicators, ...SEED_EXPANDED_INDICATORS];
const demoSeedEvidence = [...seedEvidence, ...SEED_EXPANDED_EVIDENCE];

const SOURCES_BY_ID = Object.fromEntries(seedSources.map((source) => [source.id, source]));

function scopeForIndicator(indicatorId: string, scope: ScoringScope): ScoringScope | null {
  if (scope === "external") return "external";
  if (indicatorId === "ind_009") return "full";
  return "full";
}

/** Seed indicators × primary scope (+ full for key anchors). */
export function buildSeedAnchorCases(): CalibrationCase[] {
  const cases: CalibrationCase[] = [];
  const overrides: Record<string, { bucket: CalibrationCase["expectedBucket"]; scoreRange?: [number, number] }> = {
    seed_ind_001_external: { bucket: "medium", scoreRange: [200, 499] },
    seed_ind_004_full: { bucket: "high", scoreRange: [500, 799] },
    seed_ind_008_full: { bucket: "low", scoreRange: [1, 199] },
    seed_ind_020_full: { bucket: "critical", scoreRange: [800, 1000] },
  };

  for (const indicator of demoSeedIndicators) {
    const evidence = demoSeedEvidence.filter(
      (ev) => ev.subjectId === indicator.id && ev.subjectKind === "indicator"
    );
    const scopes: ScoringScope[] =
      indicator.id === "ind_001" || indicator.id === "ind_009"
        ? ["external", "full"]
        : ["full"];

    for (const scope of scopes) {
      const effectiveScope = scopeForIndicator(indicator.id, scope);
      if (!effectiveScope) continue;
      const rubric = deriveExpectedBucket({
        indicator,
        evidence,
        sources: SOURCES_BY_ID,
        scope: effectiveScope,
      });
      const overrideHit = overrides[`seed_${indicator.id}_${effectiveScope}`];
      cases.push({
        id: `seed_${indicator.id}_${effectiveScope}`,
        indicator,
        evidence,
        sources: SOURCES_BY_ID,
        scope: effectiveScope,
        expectedBucket: overrideHit?.bucket ?? rubric.bucket,
        expectedScoreRange: overrideHit?.scoreRange ?? rubric.scoreRange,
        rationale: rubric.rationale,
        hardConstraints: rubric.hardConstraints,
        labelProvenance: overrideHit ? "rubric_override" : "rubric",
      });
    }
  }

  return cases;
}
