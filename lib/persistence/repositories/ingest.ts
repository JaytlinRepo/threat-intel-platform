import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import {
  applyNormalizedClaims,
  type ApplyNormalizedClaimsInput,
} from "@/lib/connectors/apply-normalized-claims";
import {
  auditCreateData,
  evidenceCreateData,
  indicatorCreateData,
  indicatorUpdateData,
  integrationUpdateData,
  mergeSyncEvents,
  syncEventsFromConfig,
  toEvidence,
  toIndicator,
  toIntegration,
  type IntegrationConfigPayload,
} from "../mappers";
import type { TenantContext } from "../types";

export async function ingestNormalizedClaims(
  ctx: TenantContext,
  input: ApplyNormalizedClaimsInput
): Promise<{
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
}> {
  return runInTransaction(async (tx) => {
    const integrationRow = await tx.integration.findFirst({
      where: { id: input.integrationId, tenantId: ctx.tenantId },
    });
    if (!integrationRow) {
      return { indicatorsCreated: 0, indicatorsUpdated: 0, evidenceCreated: 0 };
    }

    const [indicatorRows, evidenceRows] = await Promise.all([
      tx.indicator.findMany({ where: { tenantId: ctx.tenantId } }),
      tx.evidence.findMany({
        where: { tenantId: ctx.tenantId, id: { startsWith: "ev_ext_" } },
      }),
    ]);

    const applied = applyNormalizedClaims(
      {
        indicators: indicatorRows.map(toIndicator),
        evidence: evidenceRows.map(toEvidence),
        integration: toIntegration(integrationRow),
      },
      input
    );

    for (const indicator of applied.indicatorsToCreate) {
      await tx.indicator.create({ data: indicatorCreateData(ctx.tenantId, indicator) });
    }
    for (const indicator of applied.indicatorsToUpdate) {
      await tx.indicator.update({
        where: { id: indicator.id },
        data: indicatorUpdateData(indicator),
      });
    }
    if (applied.evidenceToCreate.length > 0) {
      await tx.evidence.createMany({
        data: applied.evidenceToCreate.map((e) => evidenceCreateData(ctx.tenantId, e)),
        skipDuplicates: true,
      });
    }

    const config = integrationRow.config as unknown as IntegrationConfigPayload;
    const syncEvents = mergeSyncEvents(
      syncEventsFromConfig(config),
      applied.syncEvent
    );

    await tx.integration.update({
      where: { id: input.integrationId },
      data: integrationUpdateData(applied.integration, { syncEvents }),
    });
    await tx.auditEntry.create({
      data: auditCreateData(ctx.tenantId, applied.auditEntry),
    });

    return {
      indicatorsCreated: applied.indicatorsCreated,
      indicatorsUpdated: applied.indicatorsUpdated,
      evidenceCreated: applied.evidenceCreated,
    };
  });
}
