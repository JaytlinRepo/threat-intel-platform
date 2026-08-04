import { isDatabaseConfigured } from "@/lib/db/config";
import { TENANT_ACME, tenantMetaById, type TenantBootstrapMeta } from "@/lib/tenants/registry";

/** Why server persistence is off — null when enabled. */
export function persistenceDisabledReason():
  | "explicitly_disabled"
  | "database_unconfigured"
  | null {
  if (process.env.USE_PERSISTENCE === "0") return "explicitly_disabled";
  if (process.env.PERSISTENCE_API_URL?.trim()) return null;
  if (!isDatabaseConfigured()) return "database_unconfigured";
  return null;
}

/** Server-side: persistence reads/writes Postgres when DATABASE_URL is set (unless disabled). */
export function isPersistenceEnabled(): boolean {
  return persistenceDisabledReason() === null;
}

/** Client-side: UI hydrates and syncs mutations unless explicitly disabled. */
export function isPersistenceEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_USE_PERSISTENCE !== "0";
}

/** Dev/seed fallback when no session tenant is available. */
export function bootstrapTenantId(): string {
  return process.env.PERSISTENCE_TENANT_ID?.trim() || TENANT_ACME.id;
}

/** @deprecated Prefer session `tenantId` — kept for seeds and legacy tests. */
export function defaultTenantId(): string {
  return bootstrapTenantId();
}

export function defaultTenantMeta(): TenantBootstrapMeta {
  const id = bootstrapTenantId();
  return (
    tenantMetaById(id) ?? {
      id,
      name: process.env.PERSISTENCE_TENANT_NAME?.trim() || TENANT_ACME.name,
      subscriptionId:
        process.env.PERSISTENCE_TENANT_SUBSCRIPTION_ID?.trim() || TENANT_ACME.subscriptionId,
      region: process.env.PERSISTENCE_TENANT_REGION?.trim() || TENANT_ACME.region,
    }
  );
}

export function tenantMetaForId(tenantId: string): TenantBootstrapMeta {
  return (
    tenantMetaById(tenantId) ?? {
      id: tenantId,
      name: tenantId,
      subscriptionId: `sub-${tenantId}`,
      region: "East US 2",
    }
  );
}
