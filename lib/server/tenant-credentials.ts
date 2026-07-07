// Tenant-scoped vendor credentials — server-only.
// Resolution order: deployment env vars → server vault → per-integration auth.

import { credentialFieldsForEntry, getCatalogEntry } from "../integration-catalog";
import { envVarToFieldKey } from "../integration-catalog-env";
import { getAdapter } from "../connectors/registry";
import { hasAdapterCredentials } from "../enrichment/credentials";
import {
  loadIntegrationAuth,
  loadVendorCredentials,
  mergeAuthConfig,
} from "./integration-vault";
import type { IntegrationKind } from "../types";

const ENV_FIELD_OVERRIDES: Partial<Record<IntegrationKind, Record<string, string>>> = {
  mandiant: {
    MANDIANT_API_KEY: "clientId",
    MANDIANT_API_SECRET: "clientSecret",
  },
};

/** Platform operator keys from deployment env — used by enrichment orchestrator and cron refresh. */
export function platformEnvCredentialsForKind(kind: IntegrationKind): Record<string, string> {
  return envCredentialsForKind(kind);
}

/** Map catalog envVars → adapter auth field keys for one integration kind. */
function envCredentialsForKind(kind: IntegrationKind): Record<string, string> {
  const entry = getCatalogEntry(kind);
  if (!entry) return {};

  const adapter = getAdapter(kind);
  const fields = adapter?.descriptor.authFields ?? credentialFieldsForEntry(entry);
  const overrides = ENV_FIELD_OVERRIDES[kind] ?? {};
  const out: Record<string, string> = {};

  for (let i = 0; i < entry.envVars.length; i++) {
    const env = entry.envVars[i];
    const value = process.env[env]?.trim();
    if (!value) continue;
    const fieldKey = overrides[env] ?? fields[i]?.key ?? envVarToFieldKey(env);
    out[fieldKey] = value;
  }
  return out;
}

export async function resolveServerCredentialsForKind(
  tenantId: string,
  kind: IntegrationKind,
  integrationIds: string[]
): Promise<Record<string, string>> {
  let merged = { ...envCredentialsForKind(kind) };
  merged = mergeAuthConfig(merged, await loadVendorCredentials(tenantId, kind));

  if (integrationIds.length > 0) {
    const perIntegration = await loadIntegrationAuth(tenantId, integrationIds[0]);
    merged = mergeAuthConfig(merged, perIntegration);
  }

  return merged;
}

export async function isServerConfiguredForKind(
  tenantId: string,
  kind: IntegrationKind,
  integrationIds: string[] = []
): Promise<boolean> {
  const config = await resolveServerCredentialsForKind(tenantId, kind, integrationIds);
  return hasAdapterCredentials(kind, config);
}
