"use server";

import { isPersistenceEnabled, defaultTenantId } from "@/lib/persistence/config";
import {
  applyIndicatorEnrichment as applyIndicatorEnrichmentRepo,
  promoteIndicator as promoteIndicatorRepo,
  submitIndicator as submitIndicatorRepo,
} from "@/lib/persistence/repositories/indicators";
import { createCase, updateCase } from "@/lib/persistence/repositories/cases";
import {
  createIntegration,
  replaceIntegration,
} from "@/lib/persistence/repositories/integrations";
import { ingestNormalizedClaims as ingestNormalizedClaimsRepo } from "@/lib/persistence/repositories/ingest";
import {
  ensureTenant,
  loadTenantCore,
  replaceTenantCore,
  seedTenantUsers,
} from "@/lib/persistence/repositories/tenant";
import type { TenantCoreSnapshot } from "@/lib/persistence/types";
import {
  createDemoTenantData,
  createEmptyTenantData,
  type TenantDataBundle,
} from "@/lib/tenant-bootstrap";
import type { AuditEntry, Case, Evidence, Indicator, Integration, PlatformEvent } from "@/lib/types";
import { platformEventCreateData } from "@/lib/persistence/mappers";
import { prisma } from "@/lib/db/client";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

function tenantId(): string {
  return defaultTenantId();
}

export async function getTenantCoreSnapshotAction(): Promise<TenantCoreSnapshot | null> {
  if (!isPersistenceEnabled()) return null;
  await ensureTenant();
  return loadTenantCore(tenantId());
}

export async function seedPersistenceTenantAction(
  mode: "empty" | "demo" = "empty"
): Promise<void> {
  if (!isPersistenceEnabled()) return;
  const bundle: TenantDataBundle =
    mode === "demo" ? createDemoTenantData() : createEmptyTenantData();
  await ensureTenant();
  await seedTenantUsers(tenantId(), bundle.users);
  await replaceTenantCore(tenantId(), bundle);
}

export async function submitIndicatorPersistenceAction(input: {
  actorId: string;
  indicator: Indicator;
  evidence: Evidence[];
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await submitIndicatorRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    {
      indicator: input.indicator,
      evidence: input.evidence,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    }
  );
}

export async function promoteIndicatorPersistenceAction(input: {
  actorId: string;
  indicatorId: string;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await promoteIndicatorRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    {
      indicatorId: input.indicatorId,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    }
  );
}

export async function applyIndicatorEnrichmentPersistenceAction(input: {
  actorId: string;
  indicatorId: string;
  enrichment: EnrichmentResult;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await applyIndicatorEnrichmentRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    {
      indicatorId: input.indicatorId,
      enrichment: input.enrichment,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    }
  );
}

export async function createCasePersistenceAction(input: {
  actorId: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createCase(
    { tenantId: tenantId(), actorId: input.actorId },
    {
      case: input.case,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    }
  );
}

export async function updateCasePersistenceAction(input: {
  actorId: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvents: PlatformEvent[];
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await updateCase(
    { tenantId: tenantId(), actorId: input.actorId },
    {
      case: input.case,
      auditEntry: input.auditEntry,
      platformEvents: input.platformEvents,
    }
  );
}

export async function createIntegrationPersistenceAction(input: {
  actorId: string;
  integration: Integration;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createIntegration(
    { tenantId: tenantId(), actorId: input.actorId },
    input.integration
  );
}

export async function replaceIntegrationPersistenceAction(input: {
  actorId: string;
  integration: Integration;
  platformEvents?: PlatformEvent[];
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await replaceIntegration(
    { tenantId: tenantId(), actorId: input.actorId },
    input.integration
  );
  if (input.platformEvents?.length) {
    const tid = tenantId();
    await prisma.$transaction(
      input.platformEvents.map((event) =>
        prisma.platformEvent.create({ data: platformEventCreateData(tid, event) })
      )
    );
  }
}

export async function ingestNormalizedClaimsPersistenceAction(input: {
  actorId: string;
  integrationId: string;
  sourceId: string;
  claims: NormalizedClaim[];
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  recordCount?: number;
}): Promise<{
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
}> {
  if (!isPersistenceEnabled()) {
    return { indicatorsCreated: 0, indicatorsUpdated: 0, evidenceCreated: 0 };
  }
  await ensureTenant();
  return ingestNormalizedClaimsRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    input
  );
}
