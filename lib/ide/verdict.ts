// Compute the exact same three-layer verdict for an IDE lookup as the enterprise
// indicator page: build a minimal indicator from the ad-hoc lookup session, then
// run the shared scoring pipeline over the vendor enrichment claims.

import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { mergeEnrichmentForScoring } from "@/lib/indicator-verdict";
import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { seedSources } from "@/lib/seed";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";
import type { LookupSessionRecord } from "./lookup-repository";

const SOURCES_BY_ID: Record<string, Source> = Object.fromEntries(
  seedSources.map((source) => [source.id, source])
);

export interface LookupVerdictBundle {
  verdict: Verdict;
  evidence: Evidence[];
  sources: Source[];
  chip: ReturnType<typeof verdictChipProps>;
}

function buildLookupIndicator(session: LookupSessionRecord): Indicator {
  return canonicalizeIndicator({
    id: session.id,
    type: session.indicatorType,
    value: session.normalizedValue,
    state: "provisional",
    createdAt: session.createdAt,
    submittedBy: "ide",
    sensitivity: "TLP:CLEAR",
    activityClass: session.inferredActivityClass ?? "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: session.mitreTechniqueIds,
  });
}

/** External-enrichment-only scoring — no tenant telemetry, analyst assertions, or internal bonuses. */
export function buildLookupVerdict(session: LookupSessionRecord): LookupVerdictBundle | null {
  if (!session.enrichment) return null;
  const indicator = buildLookupIndicator(session);
  const merged = mergeEnrichmentForScoring(indicator, [], session.enrichment);
  const verdict = computeVerdict(merged.indicator, merged.evidence, SOURCES_BY_ID, undefined, {
    scoringScope: "external",
  });
  const referencedSourceIds = new Set(verdict.decomposition.map((factor) => factor.sourceId));
  const sources = seedSources.filter((source) => referencedSourceIds.has(source.id));
  const chip = verdictChipProps(verdict);
  // No scoring evidence means the score is just the neutral 500 base — present
  // that honestly as "Insufficient" rather than a confident "High", so empty
  // lookups don't all render the same stale-looking bucket.
  if (verdict.decomposition.length === 0) {
    chip.severity = "unknown";
  }
  return { verdict, evidence: merged.evidence, sources, chip };
}
