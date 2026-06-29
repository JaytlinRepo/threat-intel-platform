"use server";

import {
  getCatalogEntry,
  isPlatformEnrichmentKind,
} from "@/lib/integration-catalog";
import type { AdapterAuthField } from "@/lib/connectors/types";
import { integrationAuthFieldsForKind, mergeAuthConfig } from "@/lib/integrations/auth-fields";
import {
  testIntegrationConnection,
  type TestConnectionResult,
} from "@/lib/integrations/test-connection";

export type { TestConnectionResult };
import { runIntegrationSyncJob } from "@/lib/jobs/run-integration-sync";
import { shouldBlockManualPull } from "@/lib/jobs/usage-policy";
import {
  querySplunkForIndicator,
  buildIndicatorSplQuery,
  type SplunkIndicatorQueryInput,
} from "@/lib/integrations/splunk-indicator-query";
import { splunkFixtureSearchResult } from "@/lib/integrations/splunk-query-fixtures";
import { SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING } from "@/lib/integrations/splunk-tab-visibility";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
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
  outcome: "success" | "partial" | "failure" | "skipped";
  durationMs: number;
  claimsReceived: number;
  indicatorsCreated: number;
  indicatorsUpdated: number;
  evidenceCreated: number;
  observationsReceived: number;
  observationsCreated?: number;
  observationsUpdated?: number;
  telemetryEvidenceCreated?: number;
  telemetryEvidenceUpdated?: number;
  indicatorsScoringUpdated?: number;
  tenantAssetsReceived?: number;
  tenantAssetsCreated?: number;
  tenantAssetsUpdated?: number;
  quotaUsedPct?: number;
  errorMessage?: string;
  errorKind?: string;
  claims?: NormalizedClaim[];
  workspaceObservations?: NormalizedWorkspaceObservation[];
  tenantAssets?: import("@/lib/connectors/types").NormalizedTenantAsset[];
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
  const fields = integrationAuthFieldsForKind(input.kind).map((f) => f.key);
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
  const fields = integrationAuthFieldsForKind(input.kind).map((f) => f.key);
  return maskAuthConfig(resolved, fields);
}

export async function getIntegrationAuthFieldsAction(
  kind: IntegrationKind
): Promise<AdapterAuthField[]> {
  return integrationAuthFieldsForKind(kind);
}

export async function testIntegrationConnectionAction(input: {
  role: Role;
  actorId: string;
  kind: IntegrationKind;
  integrationId?: string;
  config: Record<string, string>;
}): Promise<TestConnectionResult> {
  assertIntegrationAdmin(input.role);
  const tenantId = await resolveTenantId({ actorId: input.actorId });
  const existing = input.integrationId
    ? await loadIntegrationAuth(tenantId, input.integrationId)
    : {};
  const merged = mergeAuthConfig(existing, input.config);
  return testIntegrationConnection(input.kind, merged);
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
  quotaUsedPct?: number;
}): Promise<IntegrationSyncResult> {
  assertIntegrationRun(input.role);
  const tenantId = await resolveTenantId({
    actorId: input.actorId,
    tenantId: input.tenantId,
  });

  const blocked = shouldBlockManualPull({ quotaUsedPct: input.quotaUsedPct });
  if (blocked.block) {
    return {
      outcome: "skipped",
      durationMs: 0,
      claimsReceived: 0,
      indicatorsCreated: 0,
      indicatorsUpdated: 0,
      evidenceCreated: 0,
      observationsReceived: 0,
      errorMessage: blocked.message,
      errorKind: "quota_exhausted",
    };
  }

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

export type SplunkIndicatorQueryRow = {
  integrationId: string;
  integrationName: string;
  workspaceId?: string;
} & import("@/lib/integrations/splunk-indicator-query").SplunkSearchResult;

function assertIndicatorRead(role: Role): void {
  if (!can(role, "indicator.read")) {
    throw new Error("Permission denied");
  }
}

/** On-demand Splunk lookup for one indicator across configured ES connectors. */
export async function querySplunkForIndicatorAction(input: {
  role: Role;
  actorId: string;
  tenantId?: string;
  indicator: SplunkIndicatorQueryInput;
  splQuery?: string;
  integrations: Array<{
    id: string;
    displayName: string;
    kind: IntegrationKind;
    workspaceId?: string;
    authConfigured: boolean;
    status: string;
  }>;
}): Promise<SplunkIndicatorQueryRow[]> {
  assertIndicatorRead(input.role);
  const indicator: SplunkIndicatorQueryInput = {
    type: input.indicator.type,
    value: normalizeIndicatorValue(input.indicator.type, input.indicator.value),
  };
  const tenantId = await resolveTenantId({
    actorId: input.actorId,
    tenantId: input.tenantId,
  });

  const splunkRows = input.integrations.filter(
    (i) =>
      i.kind === "splunk_es" &&
      i.authConfigured &&
      i.status !== "paused"
  );
  if (splunkRows.length === 0) {
    if (SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING) {
      const fallback = splunkFixtureSearchResult({
        splQuery: input.splQuery?.trim() || buildIndicatorSplQuery(indicator),
        indicator,
      });
      return [
        {
          integrationId: "splunk_demo",
          integrationName: "Splunk ES (demo)",
          fixture: true,
          ...fallback,
        },
      ];
    }
    return [];
  }

  const results: SplunkIndicatorQueryRow[] = [];
  for (const integration of splunkRows) {
    try {
      const config = await resolveServerCredentialsForKind(tenantId, "splunk_es", [
        integration.id,
      ]);
      const outcome = await querySplunkForIndicator(config, indicator, {
        workspaceId: integration.workspaceId,
        splQuery: input.splQuery,
      });
      results.push({
        integrationId: integration.id,
        integrationName: integration.displayName,
        workspaceId: integration.workspaceId,
        ...outcome,
      });
    } catch {
      const fallback = splunkFixtureSearchResult({
        splQuery: input.splQuery?.trim() || buildIndicatorSplQuery(indicator),
        indicator,
      });
      results.push({
        integrationId: integration.id,
        integrationName: integration.displayName,
        workspaceId: integration.workspaceId,
        ...fallback,
      });
    }
  }
  return results;
}
