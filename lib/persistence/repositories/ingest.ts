import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import {
  applyNormalizedClaims,
  type ApplyNormalizedClaimsInput,
} from "@/lib/connectors/apply-normalized-claims";
import {
  applyWorkspaceObservationScoring,
  localTenantWorkspaceIds,
} from "@/lib/connectors/apply-workspace-observation-scoring";
import type { NormalizedWorkspaceObservation } from "@/lib/connectors/types";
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
  toSource,
  workspaceObservationUpsertData,
  type IntegrationConfigPayload,
} from "../mappers";
import { sourceIdForKind } from "@/lib/integration-catalog";
import type { TenantContext } from "../types";

export async function ingestNormalizedClaims(
  ctx: TenantContext,
  input: ApplyNormalizedClaimsInput
): Promise<{
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  createdIndicatorIds: string[];
}> {
  const empty = {
    indicatorsCreated: 0,
    indicatorsUpdated: 0,
    evidenceCreated: 0,
    createdIndicatorIds: [] as string[],
  };

  const result = await runInTransaction(async (tx) => {
    const integrationRow = await tx.integration.findFirst({
      where: { id: input.integrationId, tenantId: ctx.tenantId },
    });
    if (!integrationRow) {
      return empty;
    }

    const [indicatorRows, evidenceRows, sourceRows] = await Promise.all([
      tx.indicator.findMany({ where: { tenantId: ctx.tenantId } }),
      tx.evidence.findMany({
        where: { tenantId: ctx.tenantId, id: { startsWith: "ev_ext_" } },
      }),
      tx.source.findMany({ where: { tenantId: ctx.tenantId } }),
    ]);

    const applied = applyNormalizedClaims(
      {
        indicators: indicatorRows.map(toIndicator),
        evidence: evidenceRows.map(toEvidence),
        integration: toIntegration(integrationRow),
        sources: Object.fromEntries(sourceRows.map((row) => [row.id, toSource(row)])),
      },
      input
    );

    if (applied.indicatorsToCreate.length > 0) {
      await tx.indicator.createMany({
        data: applied.indicatorsToCreate.map((i) => indicatorCreateData(ctx.tenantId, i)),
        skipDuplicates: true,
      });
    }
    for (const indicator of applied.indicatorsToUpdate) {
      await tx.indicator.update({
        where: { id: indicator.id },
        data: indicatorUpdateData(indicator, { persistCanonicalValue: true }),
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
      createdIndicatorIds: applied.indicatorsToCreate.map((i) => i.id),
    };
  });

  if (result.createdIndicatorIds.length > 0) {
    const { enqueuePendingIndicatorEnrichments } = await import(
      "@/lib/enrichment/pending-ingest-enrichment-queue"
    );
    await enqueuePendingIndicatorEnrichments({
      tenantId: ctx.tenantId,
      indicatorIds: result.createdIndicatorIds,
      reason: "feed_ingest",
    });
  }

  return result;
}

export async function ingestWorkspaceObservationScoring(
  ctx: TenantContext,
  input: {
    integrationId: string;
    actorId: string;
    observations: NormalizedWorkspaceObservation[];
    consortiumHubEnabled: boolean;
  }
): Promise<{
  telemetryEvidenceCreated: number;
  telemetryEvidenceUpdated: number;
  indicatorsScoringUpdated: number;
}> {
  if (input.observations.length === 0) {
    return {
      telemetryEvidenceCreated: 0,
      telemetryEvidenceUpdated: 0,
      indicatorsScoringUpdated: 0,
    };
  }

  return runInTransaction(async (tx) => {
    const integrationRow = await tx.integration.findFirst({
      where: { id: input.integrationId, tenantId: ctx.tenantId },
    });
    if (!integrationRow) {
      return {
        telemetryEvidenceCreated: 0,
        telemetryEvidenceUpdated: 0,
        indicatorsScoringUpdated: 0,
      };
    }

    const [indicatorRows, evidenceRows, userRows] = await Promise.all([
      tx.indicator.findMany({ where: { tenantId: ctx.tenantId } }),
      tx.evidence.findMany({
        where: { tenantId: ctx.tenantId, id: { startsWith: "ev_ext_" } },
      }),
      tx.user.findMany({
        where: { tenantId: ctx.tenantId },
        select: { workspaceId: true },
      }),
    ]);

    const scoring = applyWorkspaceObservationScoring({
      integration: toIntegration(integrationRow),
      actorId: input.actorId,
      observations: input.observations,
      indicators: indicatorRows.map(toIndicator),
      evidence: evidenceRows.map(toEvidence),
      tenantWorkspaceIds: localTenantWorkspaceIds(
        userRows.map((u) => ({ workspaceId: u.workspaceId ?? undefined }))
      ),
      consortiumHubEnabled: input.consortiumHubEnabled,
    });

    for (const indicator of scoring.indicatorsToUpdate) {
      await tx.indicator.update({
        where: { id: indicator.id },
        data: indicatorUpdateData(indicator),
      });
    }
    if (scoring.evidenceToCreate.length > 0) {
      await tx.evidence.createMany({
        data: scoring.evidenceToCreate.map((e) => evidenceCreateData(ctx.tenantId, e)),
        skipDuplicates: true,
      });
    }

    const integration = toIntegration(integrationRow);
    const sourceId = sourceIdForKind(integration.kind);
    // No batched upsert here: Prisma has no `upsertMany`, and the compound
    // unique key (tenantId, workspaceId, indicatorType, indicatorValue,
    // integrationId) would need a raw `INSERT ... ON CONFLICT` to batch —
    // not worth the risk for what's already a per-pull-page-bounded list
    // (the adapter that produced `input.observations` paginates upstream).
    // All queries in this loop share the same interactive-transaction
    // connection anyway, so per-row upserts are already effectively
    // sequential; the loop just makes that explicit.
    for (const obs of input.observations) {
      const row = workspaceObservationUpsertData(ctx.tenantId, {
        id: obs.externalId,
        workspaceId: obs.workspaceId,
        indicatorType: obs.indicatorType,
        indicatorValue: obs.indicatorValue,
        observed: obs.observed,
        encounterCount: obs.encounterCount,
        firstObservedAt: obs.firstObservedAt,
        lastObservedAt: obs.lastObservedAt,
        dispositionOutcome: obs.dispositionOutcome,
        integrationId: input.integrationId,
        sourceId,
      });
      await tx.workspaceObservation.upsert({
        where: {
          tenantId_workspaceId_indicatorType_indicatorValue_integrationId: {
            tenantId: ctx.tenantId,
            workspaceId: obs.workspaceId,
            indicatorType: obs.indicatorType,
            indicatorValue: obs.indicatorValue,
            integrationId: input.integrationId,
          },
        },
        create: row,
        update: row,
      });
    }

    return {
      telemetryEvidenceCreated: scoring.telemetryEvidenceCreated,
      telemetryEvidenceUpdated: scoring.telemetryEvidenceUpdated,
      indicatorsScoringUpdated: scoring.indicatorsToUpdate.length,
    };
  });
}
