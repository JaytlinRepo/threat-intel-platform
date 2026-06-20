import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { Integration, IntegrationKind } from "@/lib/types";
import {
  integrationCreateData,
  integrationUpdateData,
  toIntegration,
  type IntegrationConfigPayload,
} from "../mappers";
import type { TenantContext } from "../types";

export async function createIntegration(
  ctx: TenantContext,
  integration: Integration
): Promise<void> {
  await getDb().integration.create({
    data: integrationCreateData(ctx.tenantId, integration),
  });
}

export async function replaceIntegration(
  ctx: TenantContext,
  integration: Integration,
  opts?: { syncEvents?: import("@/lib/types").IntegrationSyncEvent[] }
): Promise<void> {
  const existing = await getDb().integration.findFirst({
    where: { id: integration.id, tenantId: ctx.tenantId },
  });
  if (!existing) return;

  await getDb().integration.update({
    where: { id: integration.id },
    data: integrationUpdateData(integration, opts),
  });
}

export async function getIntegration(
  ctx: TenantContext,
  integrationId: string
): Promise<Integration | null> {
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId: ctx.tenantId },
  });
  return row ? toIntegration(row) : null;
}

export interface ScheduledIntegrationRow {
  tenantId: string;
  integration: Integration;
}

/** Active, authenticated connectors eligible for platform-scheduled pull. */
export async function listIntegrationsEligibleForScheduledSync(
  kinds: IntegrationKind[]
): Promise<ScheduledIntegrationRow[]> {
  if (kinds.length === 0) return [];
  const rows = await getDb().integration.findMany({
    where: {
      kind: { in: kinds },
      authConfigured: true,
      paused: false,
    },
    orderBy: [{ tenantId: "asc" }, { updatedAt: "asc" }],
  });
  return rows.map((row) => ({
    tenantId: row.tenantId,
    integration: toIntegration(row),
  }));
}

export async function getIntegrationSyncEvents(
  ctx: TenantContext,
  integrationId: string
): Promise<import("@/lib/types").IntegrationSyncEvent[]> {
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId: ctx.tenantId },
  });
  if (!row) return [];
  const config = row.config as unknown as IntegrationConfigPayload;
  return config.syncEvents ?? [];
}
