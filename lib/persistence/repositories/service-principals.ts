import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { ServicePrincipal } from "@/lib/types";
import { servicePrincipalCreateData, toServicePrincipal } from "../mappers";
import type { TenantContext } from "../types";

export async function listServicePrincipals(tenantId: string): Promise<ServicePrincipal[]> {
  const rows = await getDb().servicePrincipal.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toServicePrincipal);
}

export async function createServicePrincipal(
  ctx: TenantContext,
  sp: ServicePrincipal,
  secretHash?: string
): Promise<ServicePrincipal> {
  const row = await getDb().servicePrincipal.create({
    data: servicePrincipalCreateData(ctx.tenantId, sp, secretHash),
  });
  return toServicePrincipal(row);
}

export async function revokeServicePrincipal(
  ctx: TenantContext,
  id: string
): Promise<ServicePrincipal | null> {
  const existing = await getDb().servicePrincipal.findFirst({
    where: { id, tenantId: ctx.tenantId },
  });
  if (!existing) return null;
  const row = await getDb().servicePrincipal.update({
    where: { id },
    data: { status: "revoked" },
  });
  return toServicePrincipal(row);
}
