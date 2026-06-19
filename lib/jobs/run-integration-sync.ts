import { runAdapterPull } from "@/lib/connectors/runner";
import type { NormalizedClaim, NormalizedWorkspaceObservation } from "@/lib/connectors/types";
import { mergeWatchlistConfig } from "@/lib/watchlist-connectors";
import { sourceIdForKind } from "@/lib/integration-catalog";
import { ingestNormalizedClaimsPersistenceAction } from "@/lib/persistence/actions";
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
  claims?: NormalizedClaim[];
  workspaceObservations?: NormalizedWorkspaceObservation[];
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
      recordCount: outcome.claims.length + outcome.workspaceObservations.length,
      tenantId: input.tenantId,
    });
    indicatorsCreated = persisted.indicatorsCreated;
    indicatorsUpdated = persisted.indicatorsUpdated;
    evidenceCreated = persisted.evidenceCreated;
  }

  return {
    outcome: outcome.outcome,
    durationMs: outcome.durationMs,
    claimsReceived: outcome.claims.length,
    indicatorsCreated,
    indicatorsUpdated,
    evidenceCreated,
    observationsReceived: outcome.workspaceObservations.length,
    quotaUsedPct: outcome.quotaUsedPct,
    errorMessage: outcome.errorMessage,
    errorKind: outcome.errorKind,
    claims: isPersistenceEnabled() ? undefined : outcome.claims,
    workspaceObservations: isPersistenceEnabled()
      ? undefined
      : outcome.workspaceObservations,
  };
}
