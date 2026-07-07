// Server-side integration credential vault — never import from client code.
// Resolution: encrypted Postgres → Azure Key Vault → legacy config.auth JSON.

import { getDb } from "@/lib/db/transaction-context";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
import { activeSecretsBackend, getSecretVault } from "@/lib/secrets/factory";
import {
  integrationScope,
  vendorScope,
  type SecretVault,
} from "@/lib/secrets/types";
import { hasAdapterCredentials } from "@/lib/enrichment/credentials";
import type { IntegrationKind } from "@/lib/types";

const vendorByKind = new Map<string, Record<string, string>>();
const authByIntegration = new Map<string, Record<string, string>>();

function tenantKey(tenantId: string, suffix: string): string {
  return `${tenantId}:${suffix}`;
}

function readAuthFromConfig(config: unknown): Record<string, string> | undefined {
  if (!config || typeof config !== "object") return undefined;
  const auth = (config as { auth?: unknown }).auth;
  if (!auth || typeof auth !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(auth)) {
    if (typeof v === "string" && v.trim()) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

async function readLegacyConfigAuth(
  tenantId: string,
  integrationId: string
): Promise<Record<string, string>> {
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { config: true },
  });
  return readAuthFromConfig(row?.config) ?? {};
}

async function markAuthConfigured(
  tenantId: string,
  integrationId: string,
  configured: boolean
): Promise<void> {
  await getDb().integration.updateMany({
    where: { id: integrationId, tenantId },
    data: { authConfigured: configured },
  });
}

async function stripInlineAuth(tenantId: string, integrationId: string): Promise<void> {
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { config: true },
  });
  if (!row) return;
  const config =
    typeof row.config === "object" && row.config ? { ...(row.config as object) } : {};
  const next = { ...config, auth: {}, authVault: activeSecretsBackend() };
  await getDb().integration.update({
    where: { id: integrationId },
    data: { config: next as object },
  });
}

async function readVaultScope(
  vault: SecretVault,
  tenantId: string,
  scope: string,
  legacy: Record<string, string>
): Promise<Record<string, string>> {
  const fromVault = await vault.readScope(tenantId, scope);
  if (Object.keys(fromVault).length > 0) return fromVault;
  return legacy;
}

export async function loadVendorCredentials(
  tenantId: string,
  kind: IntegrationKind
): Promise<Record<string, string>> {
  const mem = vendorByKind.get(tenantKey(tenantId, kind));
  if (mem) return { ...mem };

  if (!isPersistenceEnabled()) return {};

  const vault = getSecretVault();
  const scope = vendorScope(kind);
  let legacy: Record<string, string> = {};
  const rows = await getDb().integration.findMany({
    where: { tenantId, kind },
    select: { config: true },
  });
  for (const row of rows) {
    const auth = readAuthFromConfig(row.config);
    if (auth) {
      legacy = { ...legacy, ...auth };
      break;
    }
  }
  const merged = await readVaultScope(vault, tenantId, scope, legacy);
  if (Object.keys(merged).length > 0) {
    vendorByKind.set(tenantKey(tenantId, kind), merged);
  }
  return { ...merged };
}

export async function saveVendorCredentials(
  tenantId: string,
  kind: IntegrationKind,
  config: Record<string, string>,
  integrationIds: string[]
): Promise<void> {
  const existing = isPersistenceEnabled()
    ? await loadVendorCredentials(tenantId, kind)
    : vendorByKind.get(tenantKey(tenantId, kind)) ?? {};
  const merged = mergeAuthConfig(existing, config);
  vendorByKind.set(tenantKey(tenantId, kind), merged);

  if (!isPersistenceEnabled()) return;

  const vault = getSecretVault();
  await vault.writeScope(tenantId, vendorScope(kind), merged);

  if (integrationIds.length === 0) return;

  for (const id of integrationIds) {
    if (activeSecretsBackend() !== "legacy") {
      await stripInlineAuth(tenantId, id);
    }
    await markAuthConfigured(tenantId, id, Object.keys(merged).length > 0);
  }
}

export async function loadIntegrationAuth(
  tenantId: string,
  integrationId: string
): Promise<Record<string, string>> {
  const mem = authByIntegration.get(tenantKey(tenantId, integrationId));
  if (mem) return { ...mem };

  if (!isPersistenceEnabled()) return {};

  const vault = getSecretVault();
  const legacy = await readLegacyConfigAuth(tenantId, integrationId);
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { kind: true },
  });
  const fromIntegration = await readVaultScope(
    vault,
    tenantId,
    integrationScope(integrationId),
    legacy
  );
  if (Object.keys(fromIntegration).length > 0) {
    authByIntegration.set(tenantKey(tenantId, integrationId), fromIntegration);
    return { ...fromIntegration };
  }

  if (row?.kind) {
    return loadVendorCredentials(tenantId, row.kind as IntegrationKind);
  }
  return {};
}

export async function saveIntegrationAuth(
  tenantId: string,
  integrationId: string,
  config: Record<string, string>
): Promise<void> {
  const existing = await loadIntegrationAuth(tenantId, integrationId);
  const merged = mergeAuthConfig(existing, config);
  authByIntegration.set(tenantKey(tenantId, integrationId), merged);

  if (!isPersistenceEnabled()) return;

  const vault = getSecretVault();
  await vault.writeScope(tenantId, integrationScope(integrationId), merged);

  if (activeSecretsBackend() !== "legacy") {
    await stripInlineAuth(tenantId, integrationId);
  } else {
    const row = await getDb().integration.findFirst({
      where: { id: integrationId, tenantId },
      select: { config: true },
    });
    if (row) {
      const nextConfig = {
        ...(typeof row.config === "object" && row.config ? row.config : {}),
        auth: merged,
      };
      await getDb().integration.update({
        where: { id: integrationId },
        data: { config: nextConfig as object },
      });
    }
  }
  const row = await getDb().integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { kind: true },
  });
  const configured = row
    ? hasAdapterCredentials(row.kind as IntegrationKind, merged)
    : Object.keys(merged).length > 0;
  await markAuthConfigured(tenantId, integrationId, configured);
}

/** Blank secret fields in `next` keep existing values. */
export function mergeAuthConfig(
  existing: Record<string, string>,
  next: Record<string, string>
): Record<string, string> {
  const out = { ...existing };
  for (const [key, value] of Object.entries(next)) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    out[key] = trimmed;
  }
  return out;
}

export function maskAuthConfig(
  config: Record<string, string>,
  fieldKeys: string[]
): { config: Record<string, string>; configured: boolean } {
  const masked: Record<string, string> = {};
  let configured = false;
  for (const key of fieldKeys) {
    if (config[key]?.trim()) {
      masked[key] = "";
      configured = true;
    } else {
      masked[key] = "";
    }
  }
  return { config: masked, configured };
}

export function defaultTenant(): string {
  return defaultTenantId();
}

/** Test helper — reset in-memory vault between tests. */
export function clearIntegrationVaultForTests(): void {
  vendorByKind.clear();
  authByIntegration.clear();
}

/** Seed in-memory vault rows in unit tests (e.g. blank placeholder keys). */
export function seedVendorCredentialsForTests(
  tenantId: string,
  kind: IntegrationKind,
  config: Record<string, string>
): void {
  vendorByKind.set(tenantKey(tenantId, kind), { ...config });
}
