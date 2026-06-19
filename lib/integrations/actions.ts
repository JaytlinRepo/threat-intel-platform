"use server";

import { runAdapterPull } from "@/lib/connectors/runner";
import { mergeWatchlistConfig } from "@/lib/watchlist-connectors";
import {
  credentialFieldsForEntry,
  getCatalogEntry,
  isPlatformEnrichmentKind,
  sourceIdForKind,
} from "@/lib/integration-catalog";
import { can } from "@/lib/rbac";
import { defaultTenantId } from "@/lib/persistence/config";
import { ingestNormalizedClaimsPersistenceAction } from "@/lib/persistence/actions";
import { isPersistenceEnabled } from "@/lib/persistence/config";
import {
  defaultTenant,
  loadIntegrationAuth,
  maskAuthConfig,
  saveIntegrationAuth,
  saveVendorCredentials,
} from "@/lib/server/integration-vault";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import type { BypassCause, IntegrationKind, Role, Watchlist } from "@/lib/types";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type { NormalizedWorkspaceObservation } from "@/lib/connectors/types";

export type IntegrationAuthView = {
  config: Record<string, string>;
  configured: boolean;
};

export type IntegrationSyncResult = {
  outcome: "success" | "partial" | "failure";
  durationMs: number;
  claimsReceived: number;
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  observationsReceived: number;
  observationsCreated?: number;
  observationsUpdated?: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  errorKind?: string;
  /** Returned when persistence is off — client applies via Zustand. */
  claims?: NormalizedClaim[];
  workspaceObservations?: NormalizedWorkspaceObservation[];
};

function assertIntegrationAdmin(role: Role): void {
  if (!can(role, "integration.configure")) {
    throw new Error("Permission denied");
  }
}

function assertIntegrationRun(role: Role): void {
  if (!can(role, "integration.configure") && !can(role, "evidence.add")) {
    throw new Error("Permission denied");
  }
}

export async function loadVendorCredentialsAction(input: {
  role: Role;
  kind: IntegrationKind;
}): Promise<IntegrationAuthView> {
  assertIntegrationAdmin(input.role);
  const entry = getCatalogEntry(input.kind);
  if (!entry) return { config: {}, configured: false };

  const tenantId = defaultTenant();
  const resolved = await resolveServerCredentialsForKind(tenantId, input.kind, []);
  const fields = credentialFieldsForEntry(entry).map((f) => f.key);
  const { config, configured } = maskAuthConfig(resolved, fields);
  return { config, configured };
}

export async function saveVendorCredentialsAction(input: {
  role: Role;
  kind: IntegrationKind;
  config: Record<string, string>;
  integrationIds: string[];
}): Promise<void> {
  assertIntegrationAdmin(input.role);
  if (isPlatformEnrichmentKind(input.kind)) {
    throw new Error("Vendor enrichment is included with the platform — no customer credentials.");
  }
  await saveVendorCredentials(
    defaultTenant(),
    input.kind,
    input.config,
    input.integrationIds
  );
}

export async function loadIntegrationAuthAction(input: {
  role: Role;
  integrationId: string;
  kind: IntegrationKind;
}): Promise<IntegrationAuthView> {
  assertIntegrationRun(input.role);
  const entry = getCatalogEntry(input.kind);
  if (!entry) return { config: {}, configured: false };

  const tenantId = defaultTenant();
  const resolved = await resolveServerCredentialsForKind(tenantId, input.kind, [
    input.integrationId,
  ]);
  const fields = credentialFieldsForEntry(entry).map((f) => f.key);
  const { config, configured } = maskAuthConfig(resolved, fields);
  return { config, configured };
}

export async function saveIntegrationAuthAction(input: {
  role: Role;
  integrationId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
}): Promise<void> {
  assertIntegrationAdmin(input.role);
  if (isPlatformEnrichmentKind(input.kind)) {
    throw new Error("Vendor enrichment is included with the platform — no customer credentials.");
  }
  const tenantId = defaultTenant();
  const existing = await loadIntegrationAuth(tenantId, input.integrationId);
  const merged = { ...existing };
  for (const [k, v] of Object.entries(input.config)) {
    if (v.trim()) merged[k] = v.trim();
  }
  await saveIntegrationAuth(tenantId, input.integrationId, merged);
}

export async function getIntegrationConfiguredAction(input: {
  role: Role;
  kind: IntegrationKind;
  integrationId?: string;
}): Promise<boolean> {
  assertIntegrationRun(input.role);
  const tenantId = defaultTenant();
  return isServerConfiguredForKind(
    tenantId,
    input.kind,
    input.integrationId ? [input.integrationId] : []
  );
}

export async function runIntegrationSyncAction(input: {
  role: Role;
  actorId: string;
  integrationId: string;
  kind: IntegrationKind;
  tenantId?: string;
  workspaceId?: string;
  bypassCauseMapping?: Record<string, BypassCause>;
  watchlists?: Watchlist[];
  inventoryIndicators?: Array<{ type: import("@/lib/types").IndicatorType; value: string }>;
  lastPullAt?: string;
}): Promise<IntegrationSyncResult> {
  assertIntegrationRun(input.role);
  const tenantId = input.tenantId ?? defaultTenantId();
  const config = await resolveServerCredentialsForKind(tenantId, input.kind, [
    input.integrationId,
  ]);
  const mergedConfig = mergeWatchlistConfig(
    input.kind,
    config,
    input.watchlists ?? []
  );

  const outcome = await runAdapterPull({
    integrationId: input.integrationId,
    tenantId,
    kind: input.kind,
    config: mergedConfig,
    workspaceId: input.workspaceId,
    bypassCauseMapping: input.bypassCauseMapping,
    inventoryIndicators: input.inventoryIndicators,
    lastPullAt: input.lastPullAt,
  });

  const sourceId = sourceIdForKind(input.kind);
  let indicatorsCreated = 0;
  let indicatorsUpdated = 0;
  let evidenceCreated = 0;

  if (isPersistenceEnabled()) {
    const persisted = await ingestNormalizedClaimsPersistenceAction({
      actorId: input.actorId,
      integrationId: input.integrationId,
      sourceId,
      claims: outcome.claims,
      outcome: outcome.outcome,
      durationMs: outcome.durationMs,
      quotaUsedPct: outcome.quotaUsedPct,
      errorMessage: outcome.errorMessage,
      recordCount: outcome.claims.length + outcome.workspaceObservations.length,
    });
    indicatorsCreated = persisted.indicatorsCreated;
    indicatorsUpdated = persisted.indicatorsUpdated;
    evidenceCreated = persisted.evidenceCreated;
  }

  return {
    outcome: outcome.outcome,
    durationMs: outcome.durationMs,
    claimsReceived: outcome.claims.length,
    indicatorsCreated,
    indicatorsUpdated,
    evidenceCreated,
    observationsReceived: outcome.workspaceObservations.length,
    quotaUsedPct: outcome.quotaUsedPct,
    errorMessage: outcome.errorMessage,
    errorKind: outcome.errorKind,
    claims: isPersistenceEnabled() ? undefined : outcome.claims,
    workspaceObservations: isPersistenceEnabled()
      ? undefined
      : outcome.workspaceObservations,
  };
}
