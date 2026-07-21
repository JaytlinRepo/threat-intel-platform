import { syncInventoryForPull } from "@/lib/integration-bootstrap-iocs";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import { withTenantContext } from "@/lib/db/tenant-context";
import { getDb } from "@/lib/db/transaction-context";
import { prisma } from "@/lib/db/client";
import {
  listIntegrationsEligibleForScheduledSync,
  recordIntegrationRateLimit,
  type ScheduledIntegrationRow,
} from "@/lib/persistence/repositories/integrations";
import type { IndicatorType, IntegrationKind } from "@/lib/types";
import {
  executeIntegrationSyncJob,
  resolveIntegrationSyncConfig,
} from "./run-integration-sync";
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

/** One indicator inventory load per tenant, reused across every due
 *  integration for that tenant (previously reloaded per integration). */
async function loadInventoryByTenant(
  tenantIds: Iterable<string>
): Promise<Map<string, Array<{ type: IndicatorType; value: string }>>> {
  const byTenant = new Map<string, Array<{ type: IndicatorType; value: string }>>();
  for (const tenantId of tenantIds) {
    if (byTenant.has(tenantId)) continue;
    const indicators = await withTenantContext(tenantId, () =>
      getDb().indicator.findMany({
        where: { tenantId },
        select: { type: true, value: true },
      })
    );
    byTenant.set(
      tenantId,
      indicators.map((row) => ({ type: row.type as IndicatorType, value: row.value }))
    );
  }
  return byTenant;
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

  const eligibleRows: ScheduledIntegrationRow[] = [];
  for (const { id: tenantId } of tenantRows) {
    const rows = await withTenantContext(tenantId, () =>
      listIntegrationsEligibleForScheduledSync([...kinds])
    );
    eligibleRows.push(...rows);
  }

  const dueRows = eligibleRows.filter((row) =>
    isIntegrationDueForScheduledPull({
      nowMs,
      lastPullAt: row.integration.lastPullAt,
      pullIntervalSeconds: row.integration.pullIntervalSeconds,
      pollIntervalMinutes: row.integration.pollIntervalMinutes,
      rateLimitedUntil: row.integration.rateLimitedUntil,
    })
  );

  if (dueRows.length === 0) {
    return { skipped: false, eligible: eligibleRows.length, due: 0, synced: 0, failures: 0 };
  }

  const inventoryByTenant = await loadInventoryByTenant(dueRows.map((row) => row.tenantId));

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
      // Resolve credentials (short tx) → adapter HTTP pull (no ambient tx) →
      // persistence write-back (each call opens its own short tx via
      // `persist()`). See lib/jobs/run-integration-sync.ts.
      const mergedConfig = await withTenantContext(row.tenantId, () =>
        resolveIntegrationSyncConfig({
          tenantId: row.tenantId,
          integrationId: row.integration.id,
          kind: row.integration.kind,
        })
      );

      const result = await executeIntegrationSyncJob({
        tenantId: row.tenantId,
        actorId,
        integrationId: row.integration.id,
        kind: row.integration.kind,
        mergedConfig,
        workspaceId: row.integration.workspaceId,
        bypassCauseMapping: row.integration.bypassCauseMapping,
        inventoryIndicators: syncInventoryForPull(
          inventoryByTenant.get(row.tenantId) ?? [],
          row.integration.kind
        ),
        lastPullAt: row.integration.lastPullAt,
      });

      if (result.errorKind === "rate_limit" && result.retryAfterSeconds) {
        const rateLimitedUntil = new Date(
          nowMs + result.retryAfterSeconds * 1000
        ).toISOString();
        await withTenantContext(row.tenantId, () =>
          recordIntegrationRateLimit(
            { tenantId: row.tenantId, actorId },
            row.integration,
            rateLimitedUntil
          )
        );
      }

      if (result.outcome === "failure") failures += 1;
      else synced += 1;
    } catch {
      failures += 1;
    }
  }

  return {
    skipped: false,
    eligible: eligibleRows.length,
    due: dueRows.length,
    synced,
    failures,
  };
}
