"use server";

import { getCatalogEntry, PLATFORM_ENRICHMENT_KINDS } from "@/lib/integration-catalog";
import { signupUrlForKind } from "@/lib/integration-secrets-manifest";
import { integrationAuthFieldsForKind } from "@/lib/integrations/auth-fields";
import { testPlatformEnrichmentConnection } from "@/lib/integrations/test-platform-enrichment";
import type { TestConnectionResult } from "@/lib/integrations/test-connection";
import { requirePlatformOperator } from "@/lib/auth/platform-operator-access";
import { bootstrapTenantId } from "@/lib/persistence/config";
import {
  loadVendorCredentials,
  maskAuthConfig,
  saveVendorCredentials,
} from "@/lib/server/integration-vault";
import {
  platformEnvCredentialsForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import type { IntegrationKind } from "@/lib/types";

export interface PlatformIntegrationVendor {
  kind: IntegrationKind;
  displayName: string;
  blurb: string;
  signupUrl?: string;
  fields: ReturnType<typeof integrationAuthFieldsForKind>;
  configured: boolean;
  configuredViaEnv: boolean;
  configuredViaVault: boolean;
  maskedConfig: Record<string, string>;
}

export async function listPlatformIntegrationsAction(input: {
  userId: string;
}): Promise<PlatformIntegrationVendor[]> {
  await requirePlatformOperator(input.userId);
  const tenantId = bootstrapTenantId();

  return Promise.all(
    PLATFORM_ENRICHMENT_KINDS.map(async (kind) => {
      const entry = getCatalogEntry(kind);
      const fields = integrationAuthFieldsForKind(kind);
      const fieldKeys = fields.map((f) => f.key);
      const envCreds = platformEnvCredentialsForKind(kind);
      const vaultCreds = await loadVendorCredentials(tenantId, kind);
      const merged = await resolveServerCredentialsForKind(tenantId, kind, []);
      const masked = maskAuthConfig(merged, fieldKeys);

      return {
        kind,
        displayName: entry?.displayName ?? kind,
        blurb: entry?.blurb ?? "",
        signupUrl: signupUrlForKind(kind),
        fields,
        configured: hasAdapterCredentials(kind, merged),
        configuredViaEnv: hasAdapterCredentials(kind, envCreds),
        configuredViaVault: hasAdapterCredentials(kind, vaultCreds),
        maskedConfig: masked.config,
      };
    })
  );
}

export async function savePlatformIntegrationAction(input: {
  userId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
}): Promise<{ configured: boolean }> {
  await requirePlatformOperator(input.userId);
  const tenantId = bootstrapTenantId();
  await saveVendorCredentials(tenantId, input.kind, input.config, []);
  const merged = await resolveServerCredentialsForKind(tenantId, input.kind, []);
  return { configured: hasAdapterCredentials(input.kind, merged) };
}

export async function testPlatformIntegrationAction(input: {
  userId: string;
  kind: IntegrationKind;
  config: Record<string, string>;
}): Promise<TestConnectionResult> {
  await requirePlatformOperator(input.userId);
  const tenantId = bootstrapTenantId();
  const existing = await resolveServerCredentialsForKind(tenantId, input.kind, []);
  const merged = { ...existing };
  for (const [key, value] of Object.entries(input.config)) {
    if (value.trim()) merged[key] = value.trim();
  }
  return testPlatformEnrichmentConnection(input.kind, merged);
}
