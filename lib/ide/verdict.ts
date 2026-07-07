// Compute the exact same three-layer verdict for an IDE lookup as the enterprise
// indicator page: build a minimal indicator from the ad-hoc lookup session, then
// run the shared scoring pipeline over the vendor enrichment claims.

import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { mergeEnrichmentForScoring } from "@/lib/indicator-verdict";
import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { computeSourceAgreement, type SourceAgreement } from "@/lib/source-agreement";
import { seedSources } from "@/lib/seed";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { LookupSessionRecord } from "./lookup-repository";

const SOURCES_BY_ID: Record<string, Source> = Object.fromEntries(
  seedSources.map((source) => [source.id, source])
);

/** Score vendor enrichment as-of reputation pull time — passive DNS timestamps must not age-decay AV verdicts. */
function enrichmentReferenceTime(enrichment: EnrichmentResult): Date {
  const decisiveClaimTypes = new Set(["reputation_assertion", "greynoise_classification"]);
  const timestamps: string[] = [];

  const considerClaim = (claim: {
    claimType: string;
    assertedAt: string;
    observedAt: string;
  }) => {
    if (!decisiveClaimTypes.has(claim.claimType)) return;
    timestamps.push(claim.assertedAt, claim.observedAt);
  };

  for (const claim of enrichment.claims) considerClaim(claim);
  for (const source of enrichment.sources) {
    for (const claim of source.claims) considerClaim(claim);
  }

  if (timestamps.length === 0) {
    for (const claim of enrichment.claims) {
      timestamps.push(claim.assertedAt, claim.observedAt);
    }
    for (const source of enrichment.sources) {
      for (const claim of source.claims) {
        timestamps.push(claim.assertedAt, claim.observedAt);
      }
    }
  }

  if (timestamps.length === 0) return new Date();
  const latestMs = Math.max(...timestamps.map((at) => new Date(at).getTime()));
  return new Date(latestMs);
}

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

function lookupVerdictChip(
  verdict: Verdict,
  indicatorId: string,
  evidence: Evidence[]
): ReturnType<typeof verdictChipProps> {
  const chip = verdictChipProps(verdict);
  if (verdict.decomposition.length === 0) {
    chip.severity = "unknown";
    return chip;
  }

  const agreement = computeSourceAgreement(indicatorId, evidence, SOURCES_BY_ID);
  if (verdict.score === 0 && agreement.supporting === 0 && agreement.contradicting > 0) {
    chip.severity = "benign";
  }

  return chip;
}

/** External-enrichment-only scoring — no tenant telemetry, analyst assertions, or internal bonuses. */
export function buildLookupVerdict(session: LookupSessionRecord): LookupVerdictBundle | null {
  if (!session.enrichment) return null;
  const indicator = buildLookupIndicator(session);
  const merged = mergeEnrichmentForScoring(indicator, [], session.enrichment);
  const verdict = computeVerdict(
    merged.indicator,
    merged.evidence,
    SOURCES_BY_ID,
    enrichmentReferenceTime(session.enrichment),
    {
      scoringScope: "external",
    }
  );
  const referencedSourceIds = new Set(verdict.decomposition.map((factor) => factor.sourceId));
  const sources = seedSources.filter((source) => referencedSourceIds.has(source.id));
  const chip = lookupVerdictChip(verdict, merged.indicator.id, merged.evidence);
  return { verdict, evidence: merged.evidence, sources, chip };
}

export function buildLookupSourceAgreement(session: LookupSessionRecord): SourceAgreement | null {
  const bundle = buildLookupVerdict(session);
  if (!bundle || bundle.evidence.length === 0) return null;
  const indicatorId = bundle.evidence[0]?.subjectId ?? session.id;
  return computeSourceAgreement(indicatorId, bundle.evidence, SOURCES_BY_ID);
}
