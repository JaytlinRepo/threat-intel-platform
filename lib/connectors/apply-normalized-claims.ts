import type { NormalizedClaim } from "./types";
import {
  reconcileIndicatorsAfterClaimIngest,
} from "./ingest-scoring";
import { computeNextPullAfter } from "@/lib/jobs/usage-policy";
import { internetNoiseTagsForVendorClaim } from "@/lib/indicator-noise";
import {
  canonicalizeNormalizedClaim,
  indicatorLookupKey,
} from "@/lib/indicator-normalize";
import type {
  AuditEntry,
  Evidence,
  Indicator,
  Integration,
  IntegrationSyncEvent,
  Source,
} from "@/lib/types";

export interface ApplyNormalizedClaimsInput {
  integrationId: string;
  sourceId: string;
  actorId: string;
  claims: NormalizedClaim[];
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  errorKind?: string;
  retryAfterSeconds?: number;
  recordCount?: number;
}

export interface ApplyNormalizedClaimsResult {
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  indicatorsToCreate: Indicator[];
  indicatorsToUpdate: Indicator[];
  evidenceToCreate: Evidence[];
  integration: Integration;
  syncEvent: IntegrationSyncEvent;
  auditEntry: AuditEntry;
}

function externalEvidenceId(externalId: string): string {
  return `ev_ext_${externalId.replace(/[^a-z0-9]+/gi, "_")}`;
}

function buildIndicatorIndex(indicators: Indicator[]): Map<string, Indicator> {
  const indByKey = new Map<string, Indicator>();
  for (const indicator of indicators) {
    const key = indicatorLookupKey(indicator.type, indicator.value);
    if (!indByKey.has(key)) {
      indByKey.set(key, indicator);
    }
  }
  return indByKey;
}

/** Pure ingest logic shared by Zustand and Postgres repositories. */
export function applyNormalizedClaims(
  state: {
    indicators: Indicator[];
    evidence: Evidence[];
    integration: Integration;
    sources?: Record<string, Source>;
  },
  input: ApplyNormalizedClaimsInput
): ApplyNormalizedClaimsResult {
  const now = new Date().toISOString();
  const nextIndicators = [...state.indicators];
  const indByKey = buildIndicatorIndex(nextIndicators);
  const evByExternalId = new Set(
    state.evidence.filter((e) => e.id.startsWith("ev_ext_")).map((e) => e.id)
  );

  let indicatorsCreated = 0;
  let indicatorsUpdated = 0;
  const indicatorsToCreate: Indicator[] = [];
  const indicatorsToUpdate: Indicator[] = [];
  const evidenceToCreate: Evidence[] = [];

  for (const rawClaim of input.claims) {
    const claim = canonicalizeNormalizedClaim(rawClaim);
    const lookupKey = indicatorLookupKey(claim.indicatorType, claim.indicatorValue);
    const existing = indByKey.get(lookupKey);
    if (!existing) {
      const newIndicator: Indicator = {
        id: `ind_${Math.random().toString(36).slice(2, 8)}`,
        type: claim.indicatorType,
        value: claim.indicatorValue,
        state: "provisional",
        createdAt: claim.observedAt,
        submittedBy: input.sourceId,
        sensitivity: "TLP:AMBER",
        activityClass: "unknown",
        tags: internetNoiseTagsForVendorClaim({
          existingTags: claim.hints?.tags ?? [],
          isMassScanner: claim.hints?.isMassScanner,
          signal: claim.signal,
        }),
        threatGroupIds: claim.hints?.threatGroupIds ?? [],
        campaignIds: [],
        internalObservation: false,
        isMassScanner: claim.hints?.isMassScanner ?? false,
        mitreTechniques: claim.hints?.mitreTechniques,
      };
      nextIndicators.push(newIndicator);
      indByKey.set(lookupKey, newIndicator);
      indicatorsToCreate.push(newIndicator);
      indicatorsCreated += 1;
    } else {
      const mergedTags = internetNoiseTagsForVendorClaim({
        existingTags: Array.from(
          new Set([...(existing.tags ?? []), ...(claim.hints?.tags ?? [])])
        ),
        isMassScanner: claim.hints?.isMassScanner,
        signal: claim.signal,
      });
      const mergedTechniques = Array.from(
        new Set([...(existing.mitreTechniques ?? []), ...(claim.hints?.mitreTechniques ?? [])])
      );
      const mergedGroups = Array.from(
        new Set([...existing.threatGroupIds, ...(claim.hints?.threatGroupIds ?? [])])
      );
      const updated: Indicator = {
        ...existing,
        value: claim.indicatorValue,
        tags: mergedTags,
        mitreTechniques:
          mergedTechniques.length > 0 ? mergedTechniques : existing.mitreTechniques,
        threatGroupIds: mergedGroups,
        isMassScanner: existing.isMassScanner || (claim.hints?.isMassScanner ?? false),
      };
      const idx = nextIndicators.findIndex((i) => i.id === existing.id);
      if (idx >= 0) nextIndicators[idx] = updated;
      indByKey.set(lookupKey, updated);
      indicatorsToUpdate.push(updated);
      indicatorsUpdated += 1;
    }

    const evId = externalEvidenceId(claim.externalId);
    if (evByExternalId.has(evId)) continue;
    const indicatorId = indByKey.get(lookupKey)!.id;
    const evidence: Evidence = {
      id: evId,
      subjectId: indicatorId,
      subjectKind: "indicator",
      claimType: claim.claimType,
      claimValue: claim.claimSummary,
      sourceId: input.sourceId,
      sourceConfidence: claim.sourceConfidence,
      observedAt: claim.observedAt,
      assertedAt: claim.assertedAt,
      isTransitive: false,
      chainOfCustody: [{ at: now, by: input.sourceId, action: "ingested" }],
      signal: claim.signal,
    };
    evByExternalId.add(evId);
    evidenceToCreate.push(evidence);
  }

  const mergedEvidence = [...state.evidence, ...evidenceToCreate];
  const reconciled = reconcileIndicatorsAfterClaimIngest({
    indicators: nextIndicators,
    evidence: mergedEvidence,
    evidenceCreated: evidenceToCreate,
    sources: state.sources,
  });
  const reconciledById = new Map(reconciled.indicators.map((i) => [i.id, i]));

  const finalIndicatorsToCreate = indicatorsToCreate.map(
    (i) => reconciledById.get(i.id) ?? i
  );
  const finalIndicatorsToUpdate = [
    ...new Map(
      indicatorsToUpdate
        .map((i) => reconciledById.get(i.id) ?? i)
        .map((i) => [i.id, i] as const)
    ).values(),
  ];

  const syncEvent: IntegrationSyncEvent = {
    id: `iev_${Math.random().toString(36).slice(2, 10)}`,
    integrationId: input.integrationId,
    at: now,
    direction: "pull",
    outcome: input.outcome,
    durationMs: input.durationMs,
    recordCount: input.recordCount ?? input.claims.length,
    errorMessage: input.errorMessage,
    errorKind: input.errorKind,
    retryAfterSeconds: input.retryAfterSeconds,
  };

  const quotaUsedPct = input.quotaUsedPct ?? state.integration.quotaUsedPct;
  const nextPullAfter = computeNextPullAfter({
    nowMs: Date.parse(now),
    outcome: input.outcome,
    errorKind: input.errorKind,
    retryAfterSeconds: input.retryAfterSeconds,
    quotaUsedPct,
    pullIntervalSeconds: state.integration.pullIntervalSeconds,
    pollIntervalMinutes: state.integration.pollIntervalMinutes,
  });

  const integration: Integration = {
    ...state.integration,
    lastPullAt: now,
    pullCount24h: state.integration.pullCount24h + input.claims.length,
    errorCount24h:
      input.outcome === "failure"
        ? state.integration.errorCount24h + 1
        : state.integration.errorCount24h,
    quotaUsedPct,
    nextPullAfter,
    status:
      input.outcome === "failure"
        ? "degraded"
        : input.outcome === "success"
          ? "healthy"
          : state.integration.status,
    updatedAt: now,
  };

  const auditEntry: AuditEntry = {
    id: `a_${Math.random().toString(36).slice(2, 10)}`,
    at: now,
    actorId: input.actorId,
    actorKind: "user",
    action: "evidence.add",
    resourceKind: "integration",
    resourceId: input.integrationId,
    justification: `Connector pull · ${indicatorsCreated} new + ${indicatorsUpdated} updated · ${evidenceToCreate.length} claims`,
  };

  return {
    indicatorsCreated,
    indicatorsUpdated,
    evidenceCreated: evidenceToCreate.length,
    indicatorsToCreate: finalIndicatorsToCreate,
    indicatorsToUpdate: finalIndicatorsToUpdate,
    evidenceToCreate,
    integration,
    syncEvent,
    auditEntry,
  };
}
