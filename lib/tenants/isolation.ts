import { bootstrapTenantId } from "@/lib/persistence/config";

export type TenantIsolationMode = "shared" | "dedicated";

/** Shared Postgres (multi-tenant SaaS) vs one customer per Worker + DATABASE_URL. */
export function tenantIsolationMode(): TenantIsolationMode {
  const raw = process.env.TENANT_ISOLATION_MODE?.trim().toLowerCase();
  return raw === "dedicated" ? "dedicated" : "shared";
}

/** When true, Postgres RLS requires app.tenant_id (no NULL bypass). Auto-on in dedicated mode. */
export function isStrictTenantRlsEnabled(): boolean {
  const explicit = process.env.STRICT_TENANT_RLS?.trim();
  if (explicit === "1" || explicit === "true") return true;
  if (explicit === "0" || explicit === "false") return false;
  return tenantIsolationMode() === "dedicated";
}

/** Dedicated deploys only serve PERSISTENCE_TENANT_ID — blocks cross-tenant hydration/mutations. */
export function assertTenantAllowed(tenantId: string): void {
  if (tenantIsolationMode() !== "dedicated") return;
  const allowed = bootstrapTenantId();
  if (tenantId !== allowed) {
    throw new Error(`Tenant ${tenantId} is not allowed in dedicated deployment (${allowed})`);
  }
}

export function dedicatedDatabaseUrlHint(): string | null {
  if (tenantIsolationMode() !== "dedicated") return null;
  return process.env.DATABASE_URL?.trim() || null;
}
