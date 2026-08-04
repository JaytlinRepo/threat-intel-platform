// Compute the exact same three-layer verdict for an IDE lookup as the enterprise
// indicator page: build a minimal indicator from the ad-hoc lookup session, then
// run the shared scoring pipeline over the vendor enrichment claims.

import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { mergeEnrichmentForScoring } from "@/lib/indicator-verdict";
import { canonicalizeIndicator } from "@/lib/indicator-normalize";
import { computeSourceAgreement, type SourceAgreement } from "@/lib/source-agreement";
import {
  computeIndicatorRecommendation,
  type IndicatorRecommendation,
} from "@/lib/indicator-recommendation";
import { seedSources } from "@/lib/seed";
import type { Evidence, Indicator, Source, Verdict } from "@/lib/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { LookupSessionRecord } from "./lookup-repository";

const SOURCES_BY_ID: Record<string, Source> = Object.fromEntries(
  seedSources.map((source) => [source.id, source])
);

/**
 * Contextual claim types that carry their OWN historical observation cadence
 * (a passive-DNS resolution's last-seen date, a WHOIS record date, etc.) rather
 * than the enrichment pull time. They must NOT anchor the scoring as-of: a
 * resolution observed a month after the reputation pull would otherwise push
 * as-of forward and age-decay the (fresh) AV verdict. Everything else is
 * verdict-bearing and anchors as-of, so same-pull detection siblings survive.
 */
const CONTEXTUAL_CLAIM_TYPES = new Set([
  "resolution",
  "passive_dns",
  "whois_record",
  "tls_observation",
  "network_telemetry",
]);

/**
 * As-of instant for scoring an ad-hoc lookup: the max `assertedAt` across every
 * verdict-bearing enrichment claim — i.e. the moment the enrichment pull
 * asserted its decisive signals.
 *
 * Why max `assertedAt` over ALL verdict-bearing claims (not just reputation /
 * GreyNoise): `selectScoringEvidence` drops any claim asserted AFTER the as-of
 * instant (it treats later assertions as future/replay). Claims from one enrich
 * pull are asserted milliseconds apart, so anchoring as-of to only reputation
 * claims silently dropped siblings asserted a few ms later — e.g. a ThreatFox
 * `malware_association` (active-C2 attribution) vanished, letting benign
 * consensus falsely floor a real C2 to the benign ceiling. Anchoring on every
 * verdict-bearing claim keeps those siblings in scope, while CONTEXTUAL claim
 * types stay excluded so a later passive-DNS observation can't age the AV
 * verdict (see CONTEXTUAL_CLAIM_TYPES). Biasing toward the exclude-list means an
 * unrecognized new claim type is kept, not silently dropped — the safe default
 * for detection signal.
 */
function enrichmentReferenceTime(enrichment: EnrichmentResult): Date {
  const anchors: string[] = [];
  const all: string[] = [];
  const consider = (claim: { claimType: string; assertedAt: string }) => {
    all.push(claim.assertedAt);
    if (!CONTEXTUAL_CLAIM_TYPES.has(claim.claimType)) anchors.push(claim.assertedAt);
  };
  for (const claim of enrichment.claims) consider(claim);
  for (const source of enrichment.sources) {
    for (const claim of source.claims) consider(claim);
  }

  // Prefer verdict-bearing anchors; fall back to all claims, then wall clock.
  const pool = anchors.length > 0 ? anchors : all;
  if (pool.length === 0) return new Date();
  return new Date(Math.max(...pool.map((at) => new Date(at).getTime())));
}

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
  const chip = lookupVerdictChip(verdict);
  return { indicator: merged.indicator, verdict, evidence: merged.evidence, sources, chip };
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
