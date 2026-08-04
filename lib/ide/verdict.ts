// Compute the exact same three-layer verdict for an IDE lookup as the enterprise
// indicator page: build a minimal indicator from the ad-hoc lookup session, then
// run the shared scoring pipeline over the vendor enrichment claims.

import { verdictChipProps } from "@/lib/scoring";
import {
  computeIndicatorVerdict,
  mergeEnrichmentForScoring,
} from "@/lib/indicator-verdict";
import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { computeSourceAgreement, type SourceAgreement } from "@/lib/source-agreement";
import {
  computeIndicatorRecommendation,
  type IndicatorRecommendation,
} from "@/lib/indicator-recommendation";
import { seedSources } from "@/lib/seed";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";
import type { LookupSessionRecord } from "./lookup-repository";

const SOURCES_BY_ID: Record<string, Source> = Object.fromEntries(
  seedSources.map((source) => [source.id, source])
);

export interface LookupVerdictBundle {
  indicator: Indicator;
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

function lookupVerdictChip(verdict: Verdict): ReturnType<typeof verdictChipProps> {
  // Severity is always one of the four score buckets (low / medium / high /
  // critical) via bucketFromScore. We deliberately do NOT emit "benign" or
  // "unknown" — a clean or evidence-thin lookup reads "Low" with its own
  // (low) confidence carrying the "how sure" signal separately.
  return verdictChipProps(verdict);
}

/** External-enrichment-only scoring — no tenant telemetry, analyst assertions, or internal bonuses. */
export function buildLookupVerdict(session: LookupSessionRecord): LookupVerdictBundle | null {
  if (!session.enrichment) return null;
  const indicator = buildLookupIndicator(session);
  // Same entrypoint as Platform MCP / workbench inventory — omit `now` so the
  // evidence-derived fresh clock (Lookup as-of) is used automatically.
  const verdict = computeIndicatorVerdict(
    indicator,
    [],
    SOURCES_BY_ID,
    session.enrichment
  );
  const merged = mergeEnrichmentForScoring(indicator, [], session.enrichment);
  const referencedSourceIds = new Set(verdict.decomposition.map((factor) => factor.sourceId));
  const sources = seedSources.filter((source) => referencedSourceIds.has(source.id));
  const chip = lookupVerdictChip(verdict);
  return {
    indicator: merged.indicator,
    verdict,
    evidence: merged.evidence,
    sources,
    chip,
  };
}

/**
 * Decision recommendation for a Lookup — the SAME block/monitor/allow logic the
 * enterprise indicator page runs, over vendor-only enrichment (no tenant
 * telemetry or org context). Lets the brief say "Allow — no action" on a clean
 * IOC instead of a hardcoded "Review vendor context" on every lookup.
 */
export function buildLookupRecommendation(
  session: LookupSessionRecord
): IndicatorRecommendation | null {
  const bundle = buildLookupVerdict(session);
  if (!bundle) return null;
  return computeIndicatorRecommendation(
    bundle.indicator,
    bundle.verdict,
    bundle.evidence,
    SOURCES_BY_ID,
    null
  );
}

export function buildLookupSourceAgreement(session: LookupSessionRecord): SourceAgreement | null {
  const bundle = buildLookupVerdict(session);
  if (!bundle || bundle.evidence.length === 0) return null;
  const indicatorId = bundle.evidence[0]?.subjectId ?? session.id;
  return computeSourceAgreement(indicatorId, bundle.evidence, SOURCES_BY_ID);
}
