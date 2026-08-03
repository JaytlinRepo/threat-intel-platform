import { prisma } from "@/lib/db/client";
import { isCustomerConnectorKind } from "@/lib/integration-catalog";
import {
  syncEventsFromConfig,
  type IntegrationConfigPayload,
} from "@/lib/persistence/mappers";
import type { IntegrationKind, IntegrationStatus, IntegrationSyncEvent } from "@/lib/types";

export interface ConnectorHealthRow {
  tenantId: string;
  tenantName: string;
  integrationId: string;
  kind: IntegrationKind;
  displayName: string;
  vendor: string;
  status: IntegrationStatus;
  authConfigured: boolean;
  paused: boolean;
  pushCount24h: number;
  pullCount24h: number;
  errorCount24h: number;
  quotaUsedPct?: number;
  lastPushAt?: string;
  lastPullAt?: string;
  lastSyncAt?: string;
  lastSyncOutcome?: IntegrationSyncEvent["outcome"];
  lastSyncError?: string;
}

export interface ConnectorHealthSnapshot {
  backend: "disabled" | "active";
  rows: ConnectorHealthRow[];
  summary: {
    total: number;
    healthy: number;
    degraded: number;
    disconnected: number;
    paused: number;
    setupNeeded: number;
  };
}

/**
 * DELIBERATE CROSS-TENANT READ — operator-only connector health dashboard.
 *
 * This is the one read in the codebase that intentionally has no
 * `where: { tenantId }`. It is NOT a forgotten filter: the ops dashboard shows
 * every tenant's connector status side by side, and the sole caller
 * (getConnectorHealthAction) gates on requirePlatformOperator() first.
 *
 * COUPLING TO WATCH: this only returns all tenants because the app's DB role
 * currently has BYPASSRLS. If that role is changed to NOBYPASSRLS to make the
 * strict tenant_isolation policy actually enforce (see lib/db/rls-guard.ts),
 * this query will return ZERO rows — no app.tenant_id GUC is set here. At that
 * point this must iterate tenants (set the GUC per tenant) or run on a
 * dedicated privileged connection. Named + isolated here so that change has one
 * obvious place to land.
 */
async function readIntegrationsAcrossAllTenants() {
  return prisma.integration.findMany({
    include: { tenant: { select: { id: true, name: true } } },
    orderBy: [{ tenant: { name: "asc" } }, { displayName: "asc" }],
  });
}

export function connectorHealthDisabled(): ConnectorHealthSnapshot {
  return {
    backend: "disabled",
    rows: [],
    summary: {
      total: 0,
      healthy: 0,
      degraded: 0,
      disconnected: 0,
      paused: 0,
      setupNeeded: 0,
    },
  };
}

export async function getConnectorHealthSnapshot(): Promise<ConnectorHealthSnapshot> {
  const rows = await readIntegrationsAcrossAllTenants();

  const healthRows: ConnectorHealthRow[] = [];

  for (const row of rows) {
    const kind = row.kind as IntegrationKind;
    if (!isCustomerConnectorKind(kind)) continue;

    const config = row.config as unknown as IntegrationConfigPayload;
    const status: IntegrationStatus = row.paused ? "paused" : config.status ?? "never_configured";
    const events = syncEventsFromConfig(config);
    const lastEvent = events[0];

    healthRows.push({
      tenantId: row.tenantId,
      tenantName: row.tenant.name,
      integrationId: row.id,
      kind,
      displayName: row.displayName,
      vendor: config.vendor ?? kind,
      status,
      authConfigured: row.authConfigured,
      paused: row.paused,
      pushCount24h: config.pushCount24h ?? 0,
      pullCount24h: config.pullCount24h ?? 0,
      errorCount24h: config.errorCount24h ?? 0,
      quotaUsedPct: config.quotaUsedPct,
      lastPushAt: config.lastPushAt,
      lastPullAt: row.lastPullAt?.toISOString(),
      lastSyncAt: lastEvent?.at,
      lastSyncOutcome: lastEvent?.outcome,
      lastSyncError: lastEvent?.errorMessage,
    });
  }

  const summary = {
    total: healthRows.length,
    healthy: healthRows.filter((r) => r.status === "healthy").length,
    degraded: healthRows.filter((r) => r.status === "degraded").length,
    disconnected: healthRows.filter((r) => r.status === "disconnected").length,
    paused: healthRows.filter((r) => r.status === "paused").length,
    setupNeeded: healthRows.filter((r) => !r.authConfigured).length,
  };

  return { backend: "active", rows: healthRows, summary };
}
