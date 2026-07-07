// Real product data for the marketing landing preview. Derived once from the
// seeded dataset and the live scoring engine so the landing mocks stay honest
// as the platform evolves — the verdict score, decomposition, source agreement,
// ingest counts, and disposition outcomes are the same values the workbench
// shows, not hand-tuned marketing numbers.
//
// Server-only by intent (imports the full seed). Call from a server component
// and pass the plain result into client props.

import { computeScoreConfidence, computeVerdict } from "./scoring";
import { formatVerdictScore } from "./verdict-display";
import { computeSourceAgreement, type SourceAgreement } from "./source-agreement";
import {
  seedIndicators,
  seedEvidence,
  seedSources,
  seedDispositions,
  seedIntegrations,
} from "./seed";
import type {
  BypassCause,
  ClaimType,
  DispositionOutcome,
  IntegrationCategory,
  IntegrationStatus,
  SourceCategory,
} from "./types";

// 185.220.101.42 — APT29 C2, internally observed, dense corroboration. The same
// indicator captured in docs/screenshots/03-workbench-indicators-detail.png.
const FEATURED_INDICATOR_ID = "ind_001";
const MAX_DECOMPOSITION_ROWS = 5;
const MAX_INGEST_ROWS = 4;

export interface LandingDecompositionRow {
  claimType: ClaimType;
  contribution: number;
  sourceName: string;
  sourceCategory: SourceCategory;
  sourceReliability: number;
  isInternal: boolean;
  isTransitive: boolean;
}

export interface LandingVerdictPreview {
  indicatorValue: string;
  indicatorType: string;
  activityClass: string;
  state: string;
  sensitivity: string;
  internalObservationCount: number;
  score: number;
  uncertaintyLow: number;
  uncertaintyHigh: number;
  completeness: number;
  confidence: number;
  modelVersion: string;
  evidenceCount: number;
  sourceCount: number;
  agreement: SourceAgreement;
  decomposition: LandingDecompositionRow[];
}

export interface LandingIngestRow {
  displayName: string;
  vendor: string;
  category: IntegrationCategory;
  pullCount24h: number;
  status: IntegrationStatus;
}

export interface LandingDispositionRow {
  controlKind: string;
  outcome: DispositionOutcome;
  bypassCause?: BypassCause;
  encounterCount: number;
  blockCount: number;
}

export interface LandingPreview {
  verdict: LandingVerdictPreview;
  ingest: LandingIngestRow[];
  dispositions: LandingDispositionRow[];
}

function sourcesById() {
  const byId: Record<string, (typeof seedSources)[number]> = {};
  for (const source of seedSources) byId[source.id] = source;
  return byId;
}

function buildVerdictPreview(): LandingVerdictPreview {
  const indicator = seedIndicators.find((i) => i.id === FEATURED_INDICATOR_ID);
  if (!indicator) {
    throw new Error(`Landing preview indicator ${FEATURED_INDICATOR_ID} missing from seed`);
  }

  const byId = sourcesById();
  const indicatorEvidence = seedEvidence.filter(
    (e) => e.subjectKind === "indicator" && e.subjectId === indicator.id
  );
  const verdict = computeVerdict(indicator, indicatorEvidence, byId);
  const agreement = computeSourceAgreement(indicator.id, seedEvidence, byId);

  const evidenceById = new Map(indicatorEvidence.map((e) => [e.id, e]));
  const decomposition = [...verdict.decomposition]
    .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
    .slice(0, MAX_DECOMPOSITION_ROWS)
    .map((factor): LandingDecompositionRow => {
      const source = byId[factor.sourceId];
      return {
        claimType: factor.claimType,
        contribution: factor.contribution,
        sourceName: source?.name ?? factor.sourceId,
        sourceCategory: source?.category ?? "feed",
        sourceReliability: source?.reliability ?? 0,
        isInternal: source?.category === "internal",
        isTransitive: evidenceById.get(factor.evidenceId)?.isTransitive ?? false,
      };
    });

  const contributingSourceIds = new Set(indicatorEvidence.map((e) => e.sourceId));

  return {
    indicatorValue: indicator.value,
    indicatorType: indicator.type,
    activityClass: indicator.activityClass,
    state: indicator.state,
    sensitivity: indicator.sensitivity,
    internalObservationCount: indicator.internalObservationCount ?? 0,
    score: formatVerdictScore(verdict.score),
    uncertaintyLow: verdict.uncertaintyLow,
    uncertaintyHigh: verdict.uncertaintyHigh,
    completeness: verdict.completeness,
    confidence: computeScoreConfidence(verdict),
    modelVersion: verdict.modelVersion,
    evidenceCount: indicatorEvidence.length,
    sourceCount: contributingSourceIds.size,
    agreement,
    decomposition,
  };
}

function buildIngestPreview(): LandingIngestRow[] {
  return seedIntegrations
    .filter((i) => i.authConfigured && i.pullCount24h > 0)
    .sort((a, b) => b.pullCount24h - a.pullCount24h)
    .slice(0, MAX_INGEST_ROWS)
    .map((i) => ({
      displayName: i.displayName,
      vendor: i.vendor,
      category: i.category,
      pullCount24h: i.pullCount24h,
      status: i.status,
    }));
}

function buildDispositionPreview(): LandingDispositionRow[] {
  return seedDispositions
    .filter((d) => d.indicatorId === FEATURED_INDICATOR_ID)
    .map((d) => ({
      controlKind: d.controlKind,
      outcome: d.outcome,
      bypassCause: d.bypassCause,
      encounterCount: d.encounterCount,
      blockCount: d.blockCount,
    }));
}

export function buildLandingPreview(): LandingPreview {
  return {
    verdict: buildVerdictPreview(),
    ingest: buildIngestPreview(),
    dispositions: buildDispositionPreview(),
  };
}
