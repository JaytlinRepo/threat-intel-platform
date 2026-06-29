// Per-vendor credential vault — keyed by IntegrationKind so the API keys
// settings page can configure feeds before a connector row exists. Production
// replaces localStorage with KMS-backed tenant secrets.

import type { IntegrationKind } from "./types";
import { integrationConfigKey } from "./integration-catalog";
import { clientCredentialStorageAllowed } from "./security/client-credential-storage";

export const VENDOR_CREDENTIALS_PREFIX = "tip:vendor-creds:";

export function vendorCredentialsKey(kind: IntegrationKind): string {
  return `${VENDOR_CREDENTIALS_PREFIX}${kind}`;
}

export function loadVendorCredentials(kind: IntegrationKind): Record<string, string> {
  if (typeof window === "undefined" || !clientCredentialStorageAllowed()) return {};
  const raw = window.localStorage.getItem(vendorCredentialsKey(kind));
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}

export function saveVendorCredentials(
  kind: IntegrationKind,
  config: Record<string, string>
): void {
  if (typeof window === "undefined" || !clientCredentialStorageAllowed()) return;
  window.localStorage.setItem(vendorCredentialsKey(kind), JSON.stringify(config));
}

/** Push vendor creds to every connected integration row of this kind. */
export function syncVendorCredentialsToIntegrations(
  kind: IntegrationKind,
  config: Record<string, string>,
  integrationIds: string[]
): void {
  if (typeof window === "undefined" || !clientCredentialStorageAllowed()) return;
  for (const id of integrationIds) {
    window.localStorage.setItem(integrationConfigKey(id), JSON.stringify(config));
  }
}

/** Merge vendor vault + any per-integration overrides (integration wins). */
export function resolveCredentialsForKind(
  kind: IntegrationKind,
  integrationIds: string[]
): Record<string, string> {
  const base = loadVendorCredentials(kind);
  if (integrationIds.length === 0) return base;
  if (typeof window === "undefined" || !clientCredentialStorageAllowed()) return base;
  const raw = window.localStorage.getItem(integrationConfigKey(integrationIds[0]));
  if (!raw) return base;
  try {
    return { ...base, ...(JSON.parse(raw) as Record<string, string>) };
  } catch {
    return base;
  }
}
