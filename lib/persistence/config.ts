import { isDatabaseConfigured } from "@/lib/db/client";

/** Server-side: persistence reads/writes Postgres when DATABASE_URL is set (unless disabled). */
export function isPersistenceEnabled(): boolean {
  if (process.env.USE_PERSISTENCE === "0") return false;
  return isDatabaseConfigured();
}

/** Client-side: UI hydrates and syncs mutations unless explicitly disabled. */
export function isPersistenceEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_USE_PERSISTENCE !== "0";
}

/** Stable tenant row id — maps to the demo / empty tenant in seed scripts. */
export function defaultTenantId(): string {
  return process.env.PERSISTENCE_TENANT_ID?.trim() || "tenant_acme_prod";
}

export function defaultTenantMeta() {
  return {
    id: defaultTenantId(),
    name: process.env.PERSISTENCE_TENANT_NAME?.trim() || "Acme Financial — Production",
    subscriptionId:
      process.env.PERSISTENCE_TENANT_SUBSCRIPTION_ID?.trim() || "sub-acme-fin-prod-7f8e",
    region: process.env.PERSISTENCE_TENANT_REGION?.trim() || "East US 2",
  };
}
