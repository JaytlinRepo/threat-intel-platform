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
  /** Vendor-reported backoff window (seconds) when `errorKind === "rate_limit"`. */
  retryAfterSeconds?: number;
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

/** Credential resolution — DB-only reads (tenant vault + per-integration auth),
 *  safe inside a short `withTenantContext` transaction. Split out from the
 *  rest of the job so callers that already hold a short tx (e.g. the
 *  scheduled cron job) can resolve config there and run the adapter's HTTP
 *  pull outside any transaction. */
export async function resolveIntegrationSyncConfig(input: {
  tenantId: string;
  integrationId: string;
  kind: IntegrationKind;
  watchlists?: Watchlist[];
}): Promise<Record<string, unknown>> {
  const config = await resolveServerCredentialsForKind(input.tenantId, input.kind, [
    input.integrationId,
  ]);
  return mergeWatchlistConfig(input.kind, config, input.watchlists ?? []);
}

/** Adapter HTTP pull + persistence write-back. `mergedConfig` must already be
 *  resolved (see `resolveIntegrationSyncConfig`). The pull itself runs with no
 *  ambient transaction; each persistence call below opens its own short tx
 *  (`persist()` → `withTenantContext`), so this function is safe to call
 *  outside any transaction. */
export async function executeIntegrationSyncJob(input: {
  tenantId: string;
  actorId: string;
  integrationId: string;
  kind: IntegrationKind;
  mergedConfig: Record<string, unknown>;
  workspaceId?: string;
  bypassCauseMapping?: Record<string, BypassCause>;
  inventoryIndicators?: Array<{ type: import("@/lib/types").IndicatorType; value: string }>;
  lastPullAt?: string;
}): Promise<IntegrationSyncJobResult> {
  const outcome = await runAdapterPull({
    integrationId: input.integrationId,
    tenantId: input.tenantId,
    kind: input.kind,
    config: input.mergedConfig,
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
    retryAfterSeconds: outcome.retryAfterSeconds,
    claims: isPersistenceEnabled() ? undefined : outcome.claims,
    workspaceObservations: isPersistenceEnabled()
      ? undefined
      : outcome.workspaceObservations,
    tenantAssets: isPersistenceEnabled() ? undefined : outcome.tenantAssets,
  };
}

/** Convenience composition of `resolveIntegrationSyncConfig` +
 *  `executeIntegrationSyncJob` for callers that don't need to split
 *  credential resolution from the HTTP pull across separate transactions
 *  (e.g. the "run sync now" UI action, which holds no ambient tx). */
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
  const mergedConfig = await resolveIntegrationSyncConfig(input);
  return executeIntegrationSyncJob({ ...input, mergedConfig });
}
