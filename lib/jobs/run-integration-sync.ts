import { runAdapterPull } from "@/lib/connectors/runner";
import type {
  NormalizedClaim,
  NormalizedTenantAsset,
  NormalizedWorkspaceObservation,
} from "@/lib/connectors/types";
import { mergeWatchlistConfig } from "@/lib/watchlist-connectors";
import { sourceIdForKind } from "@/lib/integration-catalog";
import {
  ingestNormalizedClaimsPersistenceAction,
  ingestTenantAssetsPersistenceAction,
  ingestWorkspaceObservationScoringPersistenceAction,
} from "@/lib/persistence/actions";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { resolveServerCredentialsForKind } from "@/lib/server/tenant-credentials";
import type { BypassCause, IntegrationKind, Watchlist } from "@/lib/types";

export type IntegrationSyncJobResult = {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  claimsReceived: number;
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  observationsReceived: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  errorKind?: string;
  skippedReason?: string;
  telemetryEvidenceCreated?: number;
  telemetryEvidenceUpdated?: number;
  indicatorsScoringUpdated?: number;
  tenantAssetsReceived?: number;
  tenantAssetsCreated?: number;
  tenantAssetsUpdated?: number;
  claims?: NormalizedClaim[];
  workspaceObservations?: NormalizedWorkspaceObservation[];
  tenantAssets?: NormalizedTenantAsset[];
};

export async function runIntegrationSyncJob(input: {
  tenantId: string;
  actorId: string;
  integrationId: string;
  kind: IntegrationKind;
  workspaceId?: string;
  bypassCauseMapping?: Record<string, BypassCause>;
  watchlists?: Watchlist[];
  inventoryIndicators?: Array<{ type: import("@/lib/types").IndicatorType; value: string }>;
  lastPullAt?: string;
}): Promise<IntegrationSyncJobResult> {
  const config = await resolveServerCredentialsForKind(input.tenantId, input.kind, [
    input.integrationId,
  ]);
  const mergedConfig = mergeWatchlistConfig(
    input.kind,
    config,
    input.watchlists ?? []
  );

  const outcome = await runAdapterPull({
    integrationId: input.integrationId,
    tenantId: input.tenantId,
    kind: input.kind,
    config: mergedConfig,
    workspaceId: input.workspaceId,
    bypassCauseMapping: input.bypassCauseMapping,
    inventoryIndicators: input.inventoryIndicators,
    lastPullAt: input.lastPullAt,
  });

  const sourceId = sourceIdForKind(input.kind);
  let indicatorsCreated = 0;
  let indicatorsUpdated = 0;
  let evidenceCreated = 0;
  let telemetryEvidenceCreated = 0;
  let telemetryEvidenceUpdated = 0;
  let indicatorsScoringUpdated = 0;
  let tenantAssetsCreated = 0;
  let tenantAssetsUpdated = 0;

  if (isPersistenceEnabled()) {
    const persisted = await ingestNormalizedClaimsPersistenceAction({
      actorId: input.actorId,
      integrationId: input.integrationId,
      sourceId,
      claims: outcome.claims,
      outcome: outcome.outcome,
      durationMs: outcome.durationMs,
      quotaUsedPct: outcome.quotaUsedPct,
      errorMessage: outcome.errorMessage,
      errorKind: outcome.errorKind,
      retryAfterSeconds: outcome.retryAfterSeconds,
      recordCount:
        outcome.claims.length +
        outcome.workspaceObservations.length +
        outcome.tenantAssets.length,
      tenantId: input.tenantId,
    });
    indicatorsCreated = persisted.indicatorsCreated;
    indicatorsUpdated = persisted.indicatorsUpdated;
    evidenceCreated = persisted.evidenceCreated;

    if (outcome.workspaceObservations.length > 0) {
      const scoring = await ingestWorkspaceObservationScoringPersistenceAction({
        actorId: input.actorId,
        tenantId: input.tenantId,
        integrationId: input.integrationId,
        observations: outcome.workspaceObservations,
      });
      telemetryEvidenceCreated = scoring.telemetryEvidenceCreated;
      telemetryEvidenceUpdated = scoring.telemetryEvidenceUpdated;
      indicatorsScoringUpdated = scoring.indicatorsScoringUpdated;
      evidenceCreated += scoring.telemetryEvidenceCreated;
      indicatorsUpdated += scoring.indicatorsScoringUpdated;
    }

    if (outcome.tenantAssets.length > 0) {
      const assets = await ingestTenantAssetsPersistenceAction({
        actorId: input.actorId,
        tenantId: input.tenantId,
        integrationId: input.integrationId,
        kind: input.kind,
        assets: outcome.tenantAssets,
      });
      tenantAssetsCreated = assets.created;
      tenantAssetsUpdated = assets.updated;
    }
  }

  return {
    outcome: outcome.outcome,
    durationMs: outcome.durationMs,
    claimsReceived: outcome.claims.length,
    indicatorsCreated,
    indicatorsUpdated,
    evidenceCreated,
    observationsReceived: outcome.workspaceObservations.length,
    telemetryEvidenceCreated,
    telemetryEvidenceUpdated,
    indicatorsScoringUpdated,
    tenantAssetsReceived: outcome.tenantAssets.length,
    tenantAssetsCreated,
    tenantAssetsUpdated,
    quotaUsedPct: outcome.quotaUsedPct,
    errorMessage: outcome.errorMessage,
    errorKind: outcome.errorKind,
    claims: isPersistenceEnabled() ? undefined : outcome.claims,
    workspaceObservations: isPersistenceEnabled()
      ? undefined
      : outcome.workspaceObservations,
    tenantAssets: isPersistenceEnabled() ? undefined : outcome.tenantAssets,
  };
}
