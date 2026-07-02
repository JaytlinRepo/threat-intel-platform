/** Bootstrap metadata for platform tenants (multi-tenant SaaS on shared Postgres). */

import { BRAND_NAME } from "@/lib/brand";

export interface TenantBootstrapMeta {
  id: string;
  name: string;
  subscriptionId: string;
  region: string;
}

export const TENANT_ACME: TenantBootstrapMeta = {
  id: "tenant_acme_prod",
  name: "Acme Financial — Production",
  subscriptionId: "sub-acme-fin-prod-7f8e",
  region: "East US 2",
};

export const TENANT_GLOBEX: TenantBootstrapMeta = {
  id: "tenant_globex_prod",
  name: "Globex Corporation — Production",
  subscriptionId: "sub-globex-prod-3a91",
  region: "West US 2",
};

/** Internal tenant for platform admin login (not a customer org). */
export const TENANT_THREATGRID_INTERNAL: TenantBootstrapMeta = {
  id: "tenant_threatgrid_internal",
  name: `${BRAND_NAME} — Platform`,
  subscriptionId: "sub-threatgrid-platform",
  region: "East US 2",
};

export const PLATFORM_TENANTS: TenantBootstrapMeta[] = [
  TENANT_ACME,
  TENANT_GLOBEX,
  TENANT_THREATGRID_INTERNAL,
];

export function tenantMetaById(id: string): TenantBootstrapMeta | undefined {
  return PLATFORM_TENANTS.find((t) => t.id === id);
}
