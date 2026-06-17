import { isDatabaseConfigured } from "@/lib/db/client";

/** Server-side: persistence reads/writes Postgres when both flags are set. */
export function isPersistenceEnabled(): boolean {
  return process.env.USE_PERSISTENCE === "1" && isDatabaseConfigured();
}

/** Client-side: UI attempts hydration + mutation sync when set. */
export function isPersistenceEnabledClient(): boolean {
  return process.env.NEXT_PUBLIC_USE_PERSISTENCE === "1";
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
