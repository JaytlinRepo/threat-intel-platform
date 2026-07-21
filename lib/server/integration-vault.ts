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

interface CredentialCacheEntry {
  value: Record<string, string>;
  /** null = cached indefinitely (invalidated only by an explicit save). Empty
   *  results get a short TTL instead, so a credential configured out-of-band
   *  (another process, or a save that raced this read) is picked up again
   *  soon rather than being memoized as "no creds" for the process lifetime. */
  expiresAt: number | null;
}

/** How long an empty credential lookup stays memoized before re-reading the vault. */
const EMPTY_CREDENTIAL_MEMO_TTL_MS = 30_000;

const vendorByKind = new Map<string, CredentialCacheEntry>();
const authByIntegration = new Map<string, CredentialCacheEntry>();

function tenantKey(tenantId: string, suffix: string): string {
  return `${tenantId}:${suffix}`;
}

function readMemo(
  cache: Map<string, CredentialCacheEntry>,
  key: string
): Record<string, string> | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function writeMemo(
  cache: Map<string, CredentialCacheEntry>,
  key: string,
  value: Record<string, string>
): void {
  const hasCredentials = Object.keys(value).length > 0;
  cache.set(key, {
    value,
    expiresAt: hasCredentials ? null : Date.now() + EMPTY_CREDENTIAL_MEMO_TTL_MS,
  });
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
  const key = tenantKey(tenantId, kind);
  const mem = readMemo(vendorByKind, key);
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
  writeMemo(vendorByKind, key, merged);
  return { ...merged };
}

export async function saveVendorCredentials(
  tenantId: string,
  kind: IntegrationKind,
  config: Record<string, string>,
  integrationIds: string[]
): Promise<void> {
  const key = tenantKey(tenantId, kind);
  const existing = isPersistenceEnabled()
    ? await loadVendorCredentials(tenantId, kind)
    : readMemo(vendorByKind, key) ?? {};
  const merged = mergeAuthConfig(existing, config);
  writeMemo(vendorByKind, key, merged);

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
  const key = tenantKey(tenantId, integrationId);
  const mem = readMemo(authByIntegration, key);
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
    writeMemo(authByIntegration, key, fromIntegration);
    return { ...fromIntegration };
  }

  if (row?.kind) {
    const fromVendor = await loadVendorCredentials(tenantId, row.kind as IntegrationKind);
    writeMemo(authByIntegration, key, fromVendor);
    return fromVendor;
  }
  writeMemo(authByIntegration, key, {});
  return {};
}

export async function saveIntegrationAuth(
  tenantId: string,
  integrationId: string,
  config: Record<string, string>
): Promise<void> {
  const existing = await loadIntegrationAuth(tenantId, integrationId);
  const merged = mergeAuthConfig(existing, config);
  writeMemo(authByIntegration, tenantKey(tenantId, integrationId), merged);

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
  writeMemo(vendorByKind, tenantKey(tenantId, kind), { ...config });
}
