import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { ApplyIntegrationPushInput } from "@/lib/connectors/apply-integration-push";
import { applyIntegrationPush } from "@/lib/connectors/apply-integration-push";
import {
  auditCreateData,
  integrationUpdateData,
  mergeSyncEvents,
  syncEventsFromConfig,
  toIntegration,
  type IntegrationConfigPayload,
} from "../mappers";
import type { TenantContext } from "../types";

export async function recordIntegrationPush(
  ctx: TenantContext,
  input: ApplyIntegrationPushInput
): Promise<void> {
  await runInTransaction(async (tx) => {
    const row = await tx.integration.findFirst({
      where: { id: input.integrationId, tenantId: ctx.tenantId },
    });
    if (!row) return;

    const applied = applyIntegrationPush(
      { integration: toIntegration(row) },
      input
    );

    const config = row.config as unknown as IntegrationConfigPayload;
    const syncEvents = mergeSyncEvents(syncEventsFromConfig(config), applied.syncEvent);

    await tx.integration.update({
      where: { id: input.integrationId },
      data: integrationUpdateData(applied.integration, { syncEvents }),
    });
    await tx.auditEntry.create({
      data: auditCreateData(ctx.tenantId, applied.auditEntry),
    });
  });
}

export async function listTenantIntegrations(ctx: TenantContext) {
  const rows = await getDb().integration.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toIntegration);
}
