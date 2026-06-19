import { prisma } from "@/lib/db/client";
import type { ServicePrincipal } from "@/lib/types";
import { servicePrincipalCreateData, toServicePrincipal } from "../mappers";
import type { TenantContext } from "../types";

export async function listServicePrincipals(tenantId: string): Promise<ServicePrincipal[]> {
  const rows = await prisma.servicePrincipal.findMany({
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
  const row = await prisma.servicePrincipal.create({
    data: servicePrincipalCreateData(ctx.tenantId, sp, secretHash),
  });
  return toServicePrincipal(row);
}

export async function revokeServicePrincipal(
  ctx: TenantContext,
  id: string
): Promise<ServicePrincipal | null> {
  const existing = await prisma.servicePrincipal.findFirst({
    where: { id, tenantId: ctx.tenantId },
  });
  if (!existing) return null;
  const row = await prisma.servicePrincipal.update({
    where: { id },
    data: { status: "revoked" },
  });
  return toServicePrincipal(row);
}
