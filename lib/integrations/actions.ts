"use server";

import {
  credentialFieldsForEntry,
  getCatalogEntry,
  isPlatformEnrichmentKind,
} from "@/lib/integration-catalog";
import { runIntegrationSyncJob } from "@/lib/jobs/run-integration-sync";
import { can } from "@/lib/rbac";
import { defaultTenantId } from "@/lib/persistence/config";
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
  const result = await runIntegrationSyncJob({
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

  return result;
}
