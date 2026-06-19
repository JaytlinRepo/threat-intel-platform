import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { prisma } from "@/lib/db/client";
import { listIntegrationsEligibleForScheduledSync } from "@/lib/persistence/repositories/integrations";
import type { IntegrationKind } from "@/lib/types";
import { runIntegrationSyncJob } from "./run-integration-sync";
import {
  isIntegrationDueForScheduledPull,
  SCHEDULED_CONNECTOR_KINDS,
} from "./schedule";

export type ConnectorSyncJobResult = {
  skipped: boolean;
  reason?: string;
  eligible: number;
  due: number;
  synced: number;
  failures: number;
};

function cronActorId(): string {
  return process.env.CRON_ACTOR_ID?.trim() || "actor_system_cron";
}

export async function runScheduledConnectorSyncsJob(
  opts: {
    kinds?: readonly IntegrationKind[];
    nowMs?: number;
  } = {}
): Promise<ConnectorSyncJobResult> {
  if (!isPersistenceEnabled()) {
    return { skipped: true, reason: "persistence_disabled", eligible: 0, due: 0, synced: 0, failures: 0 };
  }

  const kinds = opts.kinds ?? SCHEDULED_CONNECTOR_KINDS;
  const nowMs = opts.nowMs ?? Date.now();
  const rows = await listIntegrationsEligibleForScheduledSync([...kinds]);
  const dueRows = rows.filter((row) =>
    isIntegrationDueForScheduledPull({
      nowMs,
      lastPullAt: row.integration.lastPullAt,
      pullIntervalSeconds: row.integration.pullIntervalSeconds,
      pollIntervalMinutes: row.integration.pollIntervalMinutes,
    })
  );

  if (dueRows.length === 0) {
    return { skipped: false, eligible: rows.length, due: 0, synced: 0, failures: 0 };
  }

  let synced = 0;
  let failures = 0;
  const actorId = cronActorId();

  for (const row of dueRows) {
    const indicators = await prisma.indicator.findMany({
      where: { tenantId: row.tenantId },
      select: { type: true, value: true },
    });

    try {
      const result = await runIntegrationSyncJob({
        tenantId: row.tenantId,
        actorId,
        integrationId: row.integration.id,
        kind: row.integration.kind,
        workspaceId: row.integration.workspaceId,
        bypassCauseMapping: row.integration.bypassCauseMapping,
        watchlists: [],
        inventoryIndicators: syncInventoryForPull(
          indicators.map((i) => ({ type: i.type as import("@/lib/types").IndicatorType, value: i.value })),
          row.integration.kind
        ),
        lastPullAt: row.integration.lastPullAt,
      });
      if (result.outcome === "failure") failures += 1;
      else synced += 1;
    } catch {
      failures += 1;
    }
  }

  return {
    skipped: false,
    eligible: rows.length,
    due: dueRows.length,
    synced,
    failures,
  };
}
