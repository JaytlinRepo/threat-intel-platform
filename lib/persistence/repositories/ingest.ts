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
import type { IntegrationKind } from "@/lib/types";
import { isPersistenceEnabled, defaultTenantId } from "../config";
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

    for (const indicator of applied.indicatorsToCreate) {
      await tx.indicator.create({ data: indicatorCreateData(ctx.tenantId, indicator) });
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
    };
  });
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
    for (const evidence of scoring.evidenceToUpdate) {
      await tx.evidence.update({
        where: { id: evidence.id },
        data: evidenceCreateData(ctx.tenantId, evidence),
      });
    }

    return {
      telemetryEvidenceCreated: scoring.telemetryEvidenceCreated,
      telemetryEvidenceUpdated: scoring.telemetryEvidenceUpdated,
      indicatorsScoringUpdated: scoring.indicatorsToUpdate.length,
    };
  });
}

/** Ingest D&R encounter rows delivered via inbound connector webhook. */
export async function ingestConnectorWebhookObservations(input: {
  integrationId: string;
  kind: IntegrationKind;
  observations: NormalizedWorkspaceObservation[];
}): Promise<{
  observationsIngested: number;
  persisted: boolean;
  telemetryEvidenceCreated?: number;
  telemetryEvidenceUpdated?: number;
  indicatorsScoringUpdated?: number;
}> {
  if (!isPersistenceEnabled()) {
    return {
      observationsIngested: input.observations.length,
      persisted: false,
    };
  }

  const ctx = { tenantId: defaultTenantId() };
  const scoring = await ingestWorkspaceObservationScoring(ctx, {
    integrationId: input.integrationId,
    actorId: "system",
    observations: input.observations,
    consortiumHubEnabled: true,
  });

  return {
    observationsIngested: input.observations.length,
    persisted: true,
    ...scoring,
  };
}
