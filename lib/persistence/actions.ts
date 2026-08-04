"use server";

import {
  getSessionAuth,
  lookupTenantIdForUser,
  resolvePersistenceContext,
  resolveTenantIdForRead,
} from "@/lib/auth/resolve-tenant";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  isPersistenceEnabled,
  tenantMetaForId,
} from "@/lib/persistence/config";
import { checkTenantRateLimit } from "@/lib/persistence/tenant-rate-limit";
import { assertTenantAllowed } from "@/lib/tenants/isolation";
import {
  applyIndicatorEnrichment as applyIndicatorEnrichmentRepo,
  deprecateIndicator as deprecateIndicatorRepo,
  promoteIndicator as promoteIndicatorRepo,
  submitIndicator as submitIndicatorRepo,
  updateIndicatorCuration as updateIndicatorCurationRepo,
} from "@/lib/persistence/repositories/indicators";
import { createCase, updateCase } from "@/lib/persistence/repositories/cases";
import {
  createIntegration,
  replaceIntegration,
} from "@/lib/persistence/repositories/integrations";
import {
  ingestNormalizedClaims as ingestNormalizedClaimsRepo,
  ingestWorkspaceObservationScoring as ingestWorkspaceObservationScoringRepo,
} from "@/lib/persistence/repositories/ingest";
import { upsertTenantAssetsFromPull } from "@/lib/persistence/repositories/tenant-assets";
import { pushIndicatorOnPromoteJob } from "@/lib/integrations/push-on-promote";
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
import { createDisposition as createDispositionRepo } from "@/lib/persistence/repositories/dispositions";
import {
  createIntelligenceRequirement,
  updateIntelligenceRequirement,
} from "@/lib/persistence/repositories/intelligence-requirements";
import { updateThreatGroup as updateThreatGroupRepo } from "@/lib/persistence/repositories/threat-groups";
import { updateUserPermissions as updateUserPermissionsRepo } from "@/lib/persistence/repositories/users";
import {
  ensureTenant,
  loadTenantCore,
  replaceTenantCore,
  seedTenantUsers,
} from "@/lib/persistence/repositories/tenant";
import type { TenantContext, TenantHydrationPayload } from "@/lib/persistence/types";
import { createEmptyTenantData, type TenantDataBundle } from "@/lib/tenant-bootstrap";
import { createDemoTenantData } from "@/lib/tenant-demo";
import {
  createWatchlist,
  removeWatchlist,
} from "@/lib/persistence/repositories/watchlists";
import type { IntelligenceRequirement, ThreatGroup } from "@/lib/types";
import type {
  AuditEntry,
  Case,
  Disposition,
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
import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

type PersistInput = { actorId: string; tenantId?: string };

async function persist<T>(
  input: PersistInput,
  fn: (ctx: TenantContext) => Promise<T>
): Promise<T> {
  const ctx = await resolvePersistenceContext(input);
  if (!checkTenantRateLimit(ctx.tenantId, "write")) {
    throw new Error("Tenant rate limit exceeded");
  }
  return withTenantContext(ctx.tenantId, async () => {
    await ensureTenant(tenantMetaForId(ctx.tenantId));
    return fn(ctx);
  });
}

async function loadTenantPayload(tenantId: string): Promise<TenantHydrationPayload> {
  assertTenantAllowed(tenantId);
  if (!checkTenantRateLimit(tenantId, "read")) {
    throw new Error("Tenant rate limit exceeded");
  }
  return withTenantContext(tenantId, async () => {
    const meta = tenantMetaForId(tenantId);
    await ensureTenant(meta);
    const tenantRow = await getDb().tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, subscriptionId: true, region: true },
    });
    const displayMeta = tenantRow
      ? {
          id: tenantRow.id,
          name: tenantRow.name,
          subscriptionId: tenantRow.subscriptionId ?? meta.subscriptionId,
          region: tenantRow.region ?? meta.region,
        }
      : meta;
    let snapshot = await loadTenantCore(tenantId);
    if (
      process.env.PERSISTENCE_HYDRATION_AUTO_SEED === "1" &&
      snapshot.indicators.length === 0 &&
      snapshot.cases.length === 0 &&
      snapshot.integrations.length === 0
    ) {
      await seedTenantCore(tenantId, "empty");
      snapshot = await loadTenantCore(tenantId);
    }
    return {
      tenantId: displayMeta.id,
      tenantName: displayMeta.name,
      tenantSubscriptionId: displayMeta.subscriptionId,
      tenantRegion: displayMeta.region,
      snapshot,
    };
  });
}

async function seedTenantCore(tenantId: string, mode: "empty" | "demo"): Promise<void> {
  const bundle: TenantDataBundle =
    mode === "demo" ? createDemoTenantData() : createEmptyTenantData();
  await withTenantContext(tenantId, async () => {
    await ensureTenant(tenantMetaForId(tenantId));
    await seedTenantUsers(tenantId, bundle.users);
    await replaceTenantCore(tenantId, bundle);
  });
}

export async function getTenantCoreSnapshotAction(input?: {
  tenantId?: string;
  actorId?: string;
}): Promise<TenantHydrationPayload | null> {
  if (!isPersistenceEnabled()) return null;

  let tenantId: string | null = null;
  try {
    const session = await getSessionAuth();
    if (session) {
      tenantId = session.tenantId;
    }
  } catch {
    // No request scope (scripts / background) — fall through to explicit tenantId.
  }
  if (!tenantId && input?.tenantId) {
    tenantId = input.tenantId;
  } else if (!tenantId && input?.actorId) {
    tenantId = await lookupTenantIdForUser(input.actorId);
  } else if (!tenantId) {
    try {
      tenantId = await resolveTenantIdForRead(input?.tenantId);
    } catch {
      return null;
    }
  }

  if (!tenantId) return null;
  try {
    assertTenantAllowed(tenantId);
    return await loadTenantPayload(tenantId);
  } catch (err) {
    if (err instanceof Error && err.message.includes("rate limit")) throw err;
    if (err instanceof Error && err.message.includes("not allowed in dedicated")) return null;
    return null;
  }
}

export async function seedPersistenceTenantAction(
  mode: "empty" | "demo" = "empty",
  tenantId?: string
): Promise<void> {
  if (!isPersistenceEnabled()) return;
  let tid = tenantId;
  if (!tid) {
    try {
      tid = await resolveTenantIdForRead();
    } catch {
      return;
    }
  }
  if (!tid) return;
  await seedTenantCore(tid, mode);
}

export async function submitIndicatorPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  indicator: Indicator;
  evidence: Evidence[];
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    submitIndicatorRepo(ctx, {
      indicator: input.indicator,
      evidence: input.evidence,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    })
  );
}

export async function promoteIndicatorPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  indicatorId: string;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  const ctx = await resolvePersistenceContext(input);
  await persist(input, (tenantCtx) =>
    promoteIndicatorRepo(tenantCtx, {
      indicatorId: input.indicatorId,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    })
  );
  await pushIndicatorOnPromoteJob({
    tenantId: ctx.tenantId,
    actorId: input.actorId,
    indicatorId: input.indicatorId,
  });
}

export async function deprecateIndicatorPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  indicatorId: string;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (tenantCtx) =>
    deprecateIndicatorRepo(tenantCtx, {
      indicatorId: input.indicatorId,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    })
  );
}

export async function applyIndicatorEnrichmentPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  indicatorId: string;
  enrichment: EnrichmentResult;
  /** When omitted, only indicator + evidence are updated (auto-enrich on open). */
  auditEntry?: AuditEntry;
  platformEvent?: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    applyIndicatorEnrichmentRepo(ctx, {
      indicatorId: input.indicatorId,
      enrichment: input.enrichment,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    })
  );
}

export async function createCasePersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    createCase(ctx, {
      case: input.case,
      auditEntry: input.auditEntry,
      platformEvent: input.platformEvent,
    })
  );
}

export async function updateCasePersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  case: Case;
  auditEntry: AuditEntry;
  platformEvents: PlatformEvent[];
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    updateCase(ctx, {
      case: input.case,
      auditEntry: input.auditEntry,
      platformEvents: input.platformEvents,
    })
  );
}

export async function createIntegrationPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  integration: Integration;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => createIntegration(ctx, input.integration));
}

export async function replaceIntegrationPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  integration: Integration;
  platformEvents?: PlatformEvent[];
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, async (ctx) => {
    await replaceIntegration(ctx, input.integration);
    if (input.platformEvents?.length) {
      await runInTransaction(async (db) => {
        for (const event of input.platformEvents!) {
          await db.platformEvent.create({
            data: platformEventCreateData(ctx.tenantId, event),
          });
        }
      });
    }
  });
}

export async function ingestNormalizedClaimsPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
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
  createdIndicatorIds: string[];
}> {
  if (!isPersistenceEnabled()) {
    return {
      indicatorsCreated: 0,
      indicatorsUpdated: 0,
      evidenceCreated: 0,
      createdIndicatorIds: [],
    };
  }
  return persist(input, (ctx) => ingestNormalizedClaimsRepo(ctx, input));
}

export async function ingestWorkspaceObservationScoringPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  integrationId: string;
  observations: import("@/lib/connectors/types").NormalizedWorkspaceObservation[];
  consortiumHubEnabled?: boolean;
}): Promise<{
  telemetryEvidenceCreated: number;
  telemetryEvidenceUpdated: number;
  indicatorsScoringUpdated: number;
}> {
  if (!isPersistenceEnabled() || input.observations.length === 0) {
    return {
      telemetryEvidenceCreated: 0,
      telemetryEvidenceUpdated: 0,
      indicatorsScoringUpdated: 0,
    };
  }
  return persist(input, (ctx) =>
    ingestWorkspaceObservationScoringRepo(ctx, {
      integrationId: input.integrationId,
      actorId: input.actorId,
      observations: input.observations,
      consortiumHubEnabled: input.consortiumHubEnabled ?? false,
    })
  );
}

export async function ingestTenantAssetsPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  integrationId: string;
  kind: import("@/lib/types").IntegrationKind;
  assets: import("@/lib/connectors/types").NormalizedTenantAsset[];
}): Promise<{ created: number; updated: number }> {
  if (!isPersistenceEnabled() || input.assets.length === 0) {
    return { created: 0, updated: 0 };
  }
  return persist(input, (ctx) =>
    upsertTenantAssetsFromPull(ctx, {
      incoming: input.assets,
      externalSource: input.kind,
    })
  );
}

export async function updateIndicatorPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  indicator: Indicator;
  auditEntry: AuditEntry;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    updateIndicatorCurationRepo(ctx, {
      indicator: input.indicator,
      auditEntry: input.auditEntry,
    })
  );
}

export async function appendAuditPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  auditEntry: AuditEntry;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, async (ctx) => {
    await appendAuditEntry(ctx, input.auditEntry);
    void mirrorAuditEntry(input.auditEntry, ctx.tenantId);
  });
}

export async function appendEventPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, async (ctx) => {
    await appendPlatformEvent(ctx, input.platformEvent);
    void dispatchPlatformEventWebhooks(input.platformEvent, ctx.tenantId);
  });
}

export async function updateUserProfilePersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  userId: string;
  patch: Pick<Partial<User>, "fullName" | "positionTitle">;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => updateUserProfileRepo(ctx, input.userId, input.patch));
}

export async function updateUserPermissionsPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  userId: string;
  patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>;
}): Promise<User | null> {
  if (!isPersistenceEnabled()) return null;
  return persist(input, (ctx) =>
    updateUserPermissionsRepo(ctx, input.userId, input.patch)
  );
}

export async function createServicePrincipalPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  principal: ServicePrincipal;
  secret?: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, async (ctx) => {
    const secretHash = input.secret ? hashApiKeySecret(input.secret) : undefined;
    await createServicePrincipal(ctx, input.principal, secretHash);
  });
}

export async function revokeServicePrincipalPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  principalId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => revokeServicePrincipal(ctx, input.principalId));
}

export async function createWebhookPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  webhook: WebhookSubscription;
  signingSecret: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) =>
    createWebhook(ctx, input.webhook, hashApiKeySecret(input.signingSecret))
  );
}

export async function removeWebhookPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  webhookId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => removeWebhook(ctx, input.webhookId));
}

export async function createSavedSearchPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  search: SavedSearch;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => createSavedSearch(ctx, input.search));
}

export async function removeSavedSearchPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  searchId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => removeSavedSearch(ctx, input.searchId));
}

export async function createWatchlistPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  watchlist: Watchlist;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => createWatchlist(ctx, input.watchlist));
}

export async function removeWatchlistPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  watchlistId: string;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => removeWatchlist(ctx, input.watchlistId));
}

export async function createIntelligenceRequirementPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  requirement: IntelligenceRequirement;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => createIntelligenceRequirement(ctx, input.requirement));
}

export async function updateIntelligenceRequirementPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  requirement: IntelligenceRequirement;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => updateIntelligenceRequirement(ctx, input.requirement));
}

export async function updateThreatGroupPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  group: ThreatGroup;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, (ctx) => updateThreatGroupRepo(ctx, input.group));
}

export async function recordDispositionPersistenceAction(input: {
  actorId: string;
  tenantId?: string;
  disposition: Disposition;
  auditEntry: AuditEntry;
  platformEvent: PlatformEvent;
}): Promise<void> {
  if (!isPersistenceEnabled()) return;
  await persist(input, async (ctx) => {
    await createDispositionRepo(ctx, input.disposition);
    await appendAuditEntry(ctx, input.auditEntry);
    await appendPlatformEvent(ctx, input.platformEvent);
    void mirrorAuditEntry(input.auditEntry, ctx.tenantId);
    void dispatchPlatformEventWebhooks(input.platformEvent, ctx.tenantId);
  });
}
