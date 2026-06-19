"use server";

import { isPersistenceEnabled, defaultTenantId } from "@/lib/persistence/config";
import {
  applyIndicatorEnrichment as applyIndicatorEnrichmentRepo,
  promoteIndicator as promoteIndicatorRepo,
  submitIndicator as submitIndicatorRepo,
  updateIndicatorCuration as updateIndicatorCurationRepo,
} from "@/lib/persistence/repositories/indicators";
import { createCase, updateCase } from "@/lib/persistence/repositories/cases";
import {
  createIntegration,
  replaceIntegration,
} from "@/lib/persistence/repositories/integrations";
import { ingestNormalizedClaims as ingestNormalizedClaimsRepo } from "@/lib/persistence/repositories/ingest";
import {
  appendAuditEntry,
  appendPlatformEvent,
} from "@/lib/persistence/repositories/audit-events";
import { updateUserProfile as updateUserProfileRepo } from "@/lib/persistence/repositories/users";
import {
  createServicePrincipal,
  revokeServicePrincipal,
} from "@/lib/persistence/repositories/service-principals";
import {
  createWebhook,
  removeWebhook,
} from "@/lib/persistence/repositories/webhooks";
import {
  createSavedSearch,
  removeSavedSearch,
} from "@/lib/persistence/repositories/saved-searches";
import {
  createIntelligenceRequirement,
  updateIntelligenceRequirement,
} from "@/lib/persistence/repositories/intelligence-requirements";
import { updateUserPermissions as updateUserPermissionsRepo } from "@/lib/persistence/repositories/users";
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
import {
  createWatchlist,
  removeWatchlist,
} from "@/lib/persistence/repositories/watchlists";
import type { IntelligenceRequirement } from "@/lib/types";
import type {
  AuditEntry,
  Case,
  Evidence,
  Indicator,
  Integration,
  PlatformEvent,
  SavedSearch,
  ServicePrincipal,
  User,
  Watchlist,
  WebhookSubscription,
} from "@/lib/types";
import { mirrorAuditEntry } from "@/lib/audit/mirror";
import { dispatchPlatformEventWebhooks } from "@/lib/webhooks/dispatch";
import { hashApiKeySecret } from "@/lib/api/api-key-crypto";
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
  let snapshot = await loadTenantCore(tenantId());
  const isEmpty =
    snapshot.indicators.length === 0 &&
    snapshot.cases.length === 0 &&
    snapshot.integrations.length === 0;
  if (isEmpty) {
    await seedPersistenceTenantAction("empty");
    snapshot = await loadTenantCore(tenantId());
  }
  return snapshot;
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
  tenantId?: string;
}): Promise<{
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
}> {
  if (!isPersistenceEnabled()) {
    return { indicatorsCreated: 0, indicatorsUpdated: 0, evidenceCreated: 0 };
  }
  await ensureTenant();
  const tid = input.tenantId ?? tenantId();
  return ingestNormalizedClaimsRepo(
    { tenantId: tid, actorId: input.actorId },
    input
  );
}

export async function updateIndicatorPersistenceAction(input: {
  actorId: string;
  indicator: Indicator;
  auditEntry: AuditEntry;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await updateIndicatorCurationRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    { indicator: input.indicator, auditEntry: input.auditEntry }
  );
}

export async function appendAuditPersistenceAction(input: {
  actorId: string;
  auditEntry: AuditEntry;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  const tid = tenantId();
  await appendAuditEntry({ tenantId: tid, actorId: input.actorId }, input.auditEntry);
  void mirrorAuditEntry(input.auditEntry, tid);
}

export async function appendEventPersistenceAction(input: {
  actorId: string;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  const tid = tenantId();
  await appendPlatformEvent({ tenantId: tid, actorId: input.actorId }, input.platformEvent);
  void dispatchPlatformEventWebhooks(input.platformEvent, tid);
}

export async function updateUserProfilePersistenceAction(input: {
  actorId: string;
  userId: string;
  patch: Pick<Partial<User>, "fullName" | "positionTitle">;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await updateUserProfileRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    input.userId,
    input.patch
  );
}

export async function updateUserPermissionsPersistenceAction(input: {
  actorId: string;
  userId: string;
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>;
}): Promise<User | null> {
  if (!isPersistenceEnabled()) return null;
  await ensureTenant();
  return updateUserPermissionsRepo(
    { tenantId: tenantId(), actorId: input.actorId },
    input.userId,
    input.patch
  );
}

export async function createServicePrincipalPersistenceAction(input: {
  actorId: string;
  principal: ServicePrincipal;
  secret?: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  const secretHash = input.secret ? hashApiKeySecret(input.secret) : undefined;
  await createServicePrincipal(
    { tenantId: tenantId(), actorId: input.actorId },
    input.principal,
    secretHash
  );
}

export async function revokeServicePrincipalPersistenceAction(input: {
  actorId: string;
  principalId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await revokeServicePrincipal(
    { tenantId: tenantId(), actorId: input.actorId },
    input.principalId
  );
}

export async function createWebhookPersistenceAction(input: {
  actorId: string;
  webhook: WebhookSubscription;
  signingSecret: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createWebhook(
    { tenantId: tenantId(), actorId: input.actorId },
    input.webhook,
    hashApiKeySecret(input.signingSecret)
  );
}

export async function removeWebhookPersistenceAction(input: {
  actorId: string;
  webhookId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await removeWebhook({ tenantId: tenantId(), actorId: input.actorId }, input.webhookId);
}

export async function createSavedSearchPersistenceAction(input: {
  actorId: string;
  search: SavedSearch;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createSavedSearch(
    { tenantId: tenantId(), actorId: input.actorId },
    input.search
  );
}

export async function removeSavedSearchPersistenceAction(input: {
  actorId: string;
  searchId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await removeSavedSearch(
    { tenantId: tenantId(), actorId: input.actorId },
    input.searchId
  );
}

export async function createWatchlistPersistenceAction(input: {
  actorId: string;
  watchlist: Watchlist;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createWatchlist(
    { tenantId: tenantId(), actorId: input.actorId },
    input.watchlist
  );
}

export async function removeWatchlistPersistenceAction(input: {
  actorId: string;
  watchlistId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await removeWatchlist(
    { tenantId: tenantId(), actorId: input.actorId },
    input.watchlistId
  );
}

export async function createIntelligenceRequirementPersistenceAction(input: {
  actorId: string;
  requirement: IntelligenceRequirement;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await createIntelligenceRequirement(
    { tenantId: tenantId(), actorId: input.actorId },
    input.requirement
  );
}

export async function updateIntelligenceRequirementPersistenceAction(input: {
  actorId: string;
  requirement: IntelligenceRequirement;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await ensureTenant();
  await updateIntelligenceRequirement(
    { tenantId: tenantId(), actorId: input.actorId },
    input.requirement
  );
}
