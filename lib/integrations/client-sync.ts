import {
  runIntegrationSyncAction,
  saveIntegrationAuthAction,
  type IntegrationSyncResult,
} from "@/lib/integrations/actions";
import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { sourceIdForKind } from "@/lib/integration-catalog";
import type { Integration, IntegrationKind, Indicator, User, Watchlist } from "@/lib/types";

type IngestFn = (input: {
  integrationId: string;
  sourceId: string;
  claims: NonNullable<IntegrationSyncResult["claims"]>;
  outcome: IntegrationSyncResult["outcome"];
  durationMs: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  recordCount: number;
}) => {
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
};

/** Save credentials (when present), run server sync, optionally ingest claims into the store. */
export async function runConnectorSync(input: {
  user: User;
  integrationId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
  integration?: Integration;
  indicators: Array<Pick<Indicator, "type" | "value">>;
  watchlists: Watchlist[];
  ingestNormalizedClaims?: IngestFn;
}): Promise<IntegrationSyncResult> {
  const {
    user,
    integrationId,
    kind,
    config,
    integration,
    indicators,
    watchlists,
    ingestNormalizedClaims,
  } = input;

  const hasNewValues = Object.values(config).some((v) => v.trim().length > 0);
  if (hasNewValues) {
    await saveIntegrationAuthAction({
      role: user.role,
      actorId: user.id,
      integrationId,
      kind,
      config,
    });
  }

  const result = await runIntegrationSyncAction({
    role: user.role,
    actorId: user.id,
    integrationId,
    kind,
    workspaceId: integration?.workspaceId,
    bypassCauseMapping: integration?.bypassCauseMapping,
    watchlists,
    inventoryIndicators: syncInventoryForPull(
      indicators.map((i) => ({ type: i.type, value: i.value })),
      kind
    ),
    lastPullAt: integration?.lastPullAt,
  });

  if (result.claims?.length && ingestNormalizedClaims) {
    const persisted = ingestNormalizedClaims({
      integrationId,
      sourceId: sourceIdForKind(kind),
      claims: result.claims,
      outcome: result.outcome,
      durationMs: result.durationMs,
      quotaUsedPct: result.quotaUsedPct,
      errorMessage: result.errorMessage,
      recordCount: result.claims.length,
    });
    return {
      ...result,
      indicatorsCreated: persisted.indicatorsCreated,
      indicatorsUpdated: persisted.indicatorsUpdated,
      evidenceCreated: persisted.evidenceCreated,
    };
  }

  return result;
}
