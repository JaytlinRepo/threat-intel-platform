"use server";

import {
  credentialFieldsForEntry,
  getCatalogEntry,
  isPlatformEnrichmentKind,
} from "@/lib/integration-catalog";
import { runIntegrationSyncJob } from "@/lib/jobs/run-integration-sync";
import { can } from "@/lib/rbac";
import { getSessionAuth, resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import {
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
import type { NormalizedClaim, NormalizedWorkspaceObservation } from "@/lib/connectors/types";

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

async function resolveTenantId(input: {
  actorId?: string;
  tenantId?: string;
}): Promise<string> {
  if (input.actorId) {
    const actorId = input.actorId;
    return (await resolvePersistenceContext({ actorId, tenantId: input.tenantId })).tenantId;
  }
  const session = await getSessionAuth();
  if (!session) throw new Error("Unauthorized");
  return session.tenantId;
}

export async function loadVendorCredentialsAction(input: {
  role: Role;
  actorId: string;
  kind: IntegrationKind;
}): Promise<IntegrationAuthView> {
  assertIntegrationAdmin(input.role);
  const entry = getCatalogEntry(input.kind);
  if (!entry) return { config: {}, configured: false };

  const tenantId = await resolveTenantId({ actorId: input.actorId });
  const resolved = await resolveServerCredentialsForKind(tenantId, input.kind, []);
  const fields = credentialFieldsForEntry(entry).map((f) => f.key);
  return maskAuthConfig(resolved, fields);
}

export async function saveVendorCredentialsAction(input: {
  role: Role;
  actorId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
  integrationIds: string[];
}): Promise<void> {
  assertIntegrationAdmin(input.role);
  if (isPlatformEnrichmentKind(input.kind)) {
    throw new Error("Vendor enrichment is included with the platform — no customer credentials.");
  }
  const tenantId = await resolveTenantId({ actorId: input.actorId });
  await saveVendorCredentials(tenantId, input.kind, input.config, input.integrationIds);
}

export async function loadIntegrationAuthAction(input: {
  role: Role;
  actorId: string;
  integrationId: string;
  kind: IntegrationKind;
}): Promise<IntegrationAuthView> {
  assertIntegrationRun(input.role);
  const entry = getCatalogEntry(input.kind);
  if (!entry) return { config: {}, configured: false };

  const tenantId = await resolveTenantId({ actorId: input.actorId });
  const resolved = await resolveServerCredentialsForKind(tenantId, input.kind, [
    input.integrationId,
  ]);
  const fields = credentialFieldsForEntry(entry).map((f) => f.key);
  return maskAuthConfig(resolved, fields);
}

export async function saveIntegrationAuthAction(input: {
  role: Role;
  actorId: string;
  integrationId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
  tenantId?: string;
}): Promise<void> {
  assertIntegrationAdmin(input.role);
  if (isPlatformEnrichmentKind(input.kind)) {
    throw new Error("Vendor enrichment is included with the platform — no customer credentials.");
  }
  const tenantId = await resolveTenantId({
    actorId: input.actorId,
    tenantId: input.tenantId,
  });
  const existing = await loadIntegrationAuth(tenantId, input.integrationId);
  const merged = { ...existing };
  for (const [k, v] of Object.entries(input.config)) {
    if (v.trim()) merged[k] = v.trim();
  }
  await saveIntegrationAuth(tenantId, input.integrationId, merged);
}

export async function getIntegrationConfiguredAction(input: {
  role: Role;
  actorId: string;
  kind: IntegrationKind;
  integrationId?: string;
}): Promise<boolean> {
  assertIntegrationRun(input.role);
  const tenantId = await resolveTenantId({ actorId: input.actorId });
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
  const tenantId = await resolveTenantId({
    actorId: input.actorId,
    tenantId: input.tenantId,
  });
  return runIntegrationSyncJob({
    tenantId,
    actorId: input.actorId,
    integrationId: input.integrationId,
    kind: input.kind,
    workspaceId: input.workspaceId,
    bypassCauseMapping: input.bypassCauseMapping,
    watchlists: input.watchlists,
    inventoryIndicators: input.inventoryIndicators,
    lastPullAt: input.lastPullAt,
  });
}
