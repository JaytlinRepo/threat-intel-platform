// Server-side integration credential vault — never import from client code.
// Prototype: in-process maps per tenant. With persistence: Integration.config.auth.

import { prisma } from "@/lib/db/client";
import { defaultTenantId, isPersistenceEnabled } from "@/lib/persistence/config";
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

export async function loadVendorCredentials(
  tenantId: string,
  kind: IntegrationKind
): Promise<Record<string, string>> {
  const mem = vendorByKind.get(tenantKey(tenantId, kind));
  if (mem) return { ...mem };

  if (!isPersistenceEnabled()) return {};

  const rows = await prisma.integration.findMany({
    where: { tenantId, kind },
    select: { config: true },
  });
  for (const row of rows) {
    const auth = readAuthFromConfig(row.config);
    if (auth) return { ...auth };
  }
  return {};
}

export async function saveVendorCredentials(
  tenantId: string,
  kind: IntegrationKind,
  config: Record<string, string>,
  integrationIds: string[]
): Promise<void> {
  const existing = await loadVendorCredentials(tenantId, kind);
  const merged = mergeAuthConfig(existing, config);
  vendorByKind.set(tenantKey(tenantId, kind), merged);

  if (!isPersistenceEnabled() || integrationIds.length === 0) return;

  for (const id of integrationIds) {
    await mergeIntegrationAuth(tenantId, id, merged);
  }
}

export async function loadIntegrationAuth(
  tenantId: string,
  integrationId: string
): Promise<Record<string, string>> {
  const mem = authByIntegration.get(tenantKey(tenantId, integrationId));
  if (mem) return { ...mem };

  if (!isPersistenceEnabled()) return {};

  const row = await prisma.integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { config: true, kind: true },
  });
  if (!row) return {};

  const perRow = readAuthFromConfig(row.config);
  if (perRow) return { ...perRow };

  return loadVendorCredentials(tenantId, row.kind as IntegrationKind);
}

export async function saveIntegrationAuth(
  tenantId: string,
  integrationId: string,
  config: Record<string, string>
): Promise<void> {
  const merged = await mergeIntegrationAuth(tenantId, integrationId, config);
  authByIntegration.set(tenantKey(tenantId, integrationId), merged);
}

async function mergeIntegrationAuth(
  tenantId: string,
  integrationId: string,
  config: Record<string, string>
): Promise<Record<string, string>> {
  const existing = await loadIntegrationAuth(tenantId, integrationId);
  const merged = mergeAuthConfig(existing, config);

  if (!isPersistenceEnabled()) return merged;

  const row = await prisma.integration.findFirst({
    where: { id: integrationId, tenantId },
    select: { config: true },
  });
  if (!row) return merged;

  const nextConfig = {
    ...(typeof row.config === "object" && row.config ? row.config : {}),
    auth: merged,
  };
  await prisma.integration.update({
    where: { id: integrationId },
    data: {
      config: nextConfig as object,
      authConfigured: Object.keys(merged).length > 0,
    },
  });
  return merged;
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
