// Ingestion entry point — wraps runAdapterPull + the store's
// ingestNormalizedClaims mutation in a single callable. UI invokes this from
// the "Run sync now" button on /profile/integrations/[id]. Production swaps
// the store layer for Prisma upserts; runner contract stays the same.

import { runAdapterPull, type RunnerInput } from "./runner";
import { mergeWatchlistConfig } from "../watchlist-connectors";
import type { useStore as UseStoreType } from "../store";

export interface IngestSummary {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  claimsReceived: number;
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  observationsReceived: number;
  observationsCreated: number;
  observationsUpdated: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  errorKind?: string;
}

/**
 * Pull from one configured integration and persist the result. Returns a
 * summary suitable for inline rendering ("12 new · 4 updated · 18 claims").
 * Never throws — adapter failures land as `outcome: 'failure'` with an
 * errorMessage, so the UI can render the error without try/catch.
 */
export async function runIntegrationPull(
  input: RunnerInput & {
    sourceId: string;
    store: typeof UseStoreType extends { getState: () => infer S } ? { getState: () => S } : never;
  }
): Promise<IngestSummary> {
  const { sourceId, store, ...runnerInput } = input;
  const state = store.getState();
  const integration = state.integrations.find((i) => i.id === runnerInput.integrationId);
  const watchlists = state.watchlists;
  const config = mergeWatchlistConfig(runnerInput.kind, runnerInput.config, watchlists);
  const outcome = await runAdapterPull({
    ...runnerInput,
    config,
    workspaceId: integration?.workspaceId,
    bypassCauseMapping: integration?.bypassCauseMapping,
    inventoryIndicators: state.indicators.map((i) => ({ type: i.type, value: i.value })),
    lastPullAt: integration?.lastPullAt,
  });

  // Persist the result regardless of outcome — even a failure deserves a
  // sync event so the UI surfaces "tried at 14:32, failed: auth."
  const persistResult = store.getState().ingestNormalizedClaims({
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
  });

  const obsResult =
    outcome.workspaceObservations.length > 0
      ? store.getState().ingestWorkspaceObservations({
          integrationId: input.integrationId,
          observations: outcome.workspaceObservations,
          outcome: outcome.outcome,
          durationMs: outcome.durationMs,
          errorMessage: outcome.errorMessage,
        })
      : {
          observationsCreated: 0,
          observationsUpdated: 0,
          telemetryEvidenceCreated: 0,
          telemetryEvidenceUpdated: 0,
          indicatorsScoringUpdated: 0,
        };

  const assetResult =
    outcome.tenantAssets.length > 0
      ? store.getState().ingestTenantAssets({
          integrationId: input.integrationId,
          assets: outcome.tenantAssets,
          externalSource: runnerInput.kind,
          outcome: outcome.outcome,
          durationMs: outcome.durationMs,
          errorMessage: outcome.errorMessage,
        })
      : { assetsCreated: 0, assetsUpdated: 0 };

  return {
    outcome: outcome.outcome,
    durationMs: outcome.durationMs,
    claimsReceived: outcome.claims.length,
    indicatorsCreated: persistResult.indicatorsCreated,
    indicatorsUpdated: persistResult.indicatorsUpdated,
    evidenceCreated: persistResult.evidenceCreated,
    observationsReceived: outcome.workspaceObservations.length,
    observationsCreated: obsResult.observationsCreated,
    observationsUpdated: obsResult.observationsUpdated,
    quotaUsedPct: outcome.quotaUsedPct,
    errorMessage: outcome.errorMessage,
    errorKind: outcome.errorKind,
  };
}
