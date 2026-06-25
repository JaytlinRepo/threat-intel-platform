import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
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
  const tenantRows = await prisma.tenant.findMany({ select: { id: true } });

  const dueRows: Awaited<ReturnType<typeof listIntegrationsEligibleForScheduledSync>> = [];
  for (const { id: tenantId } of tenantRows) {
    const rows = await withTenantContext(tenantId, () =>
      listIntegrationsEligibleForScheduledSync([...kinds])
    );
    dueRows.push(
      ...rows.filter((row) =>
        isIntegrationDueForScheduledPull({
          nowMs,
          lastPullAt: row.integration.lastPullAt,
          pullIntervalSeconds: row.integration.pullIntervalSeconds,
          pollIntervalMinutes: row.integration.pollIntervalMinutes,
        })
      )
    );
  }

  const eligibleCount = await (async () => {
    let total = 0;
    for (const { id: tenantId } of tenantRows) {
      total += (
        await withTenantContext(tenantId, () =>
          listIntegrationsEligibleForScheduledSync([...kinds])
        )
      ).length;
    }
    return total;
  })();

  if (dueRows.length === 0) {
    return { skipped: false, eligible: eligibleCount, due: 0, synced: 0, failures: 0 };
  }

  let synced = 0;
  let failures = 0;
  const actorId = cronActorId();

  for (const row of dueRows) {
    if (
      (row.integration.kind === "splunk_es" ||
        row.integration.kind === "microsoft_sentinel") &&
      !row.integration.workspaceId
    ) {
      continue;
    }
    try {
      await withTenantContext(row.tenantId, async () => {
        const indicators = await getDb().indicator.findMany({
          where: { tenantId: row.tenantId },
          select: { type: true, value: true },
        });

        const result = await runIntegrationSyncJob({
          tenantId: row.tenantId,
          actorId,
          integrationId: row.integration.id,
          kind: row.integration.kind,
          workspaceId: row.integration.workspaceId,
          bypassCauseMapping: row.integration.bypassCauseMapping,
          watchlists: [],
          inventoryIndicators: syncInventoryForPull(
            indicators.map((i) => ({
              type: i.type as import("@/lib/types").IndicatorType,
              value: i.value,
            })),
            row.integration.kind
          ),
          lastPullAt: row.integration.lastPullAt,
        });
        if (result.outcome === "failure") failures += 1;
        else synced += 1;
      });
    } catch {
      failures += 1;
    }
  }

  return {
    skipped: false,
    eligible: eligibleCount,
    due: dueRows.length,
    synced,
    failures,
  };
}
