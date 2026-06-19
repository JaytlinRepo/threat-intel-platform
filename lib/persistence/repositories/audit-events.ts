import { prisma } from "@/lib/db/client";
import type { AuditEntry, PlatformEvent } from "@/lib/types";
import { auditCreateData, platformEventCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function appendAuditEntry(
  ctx: TenantContext,
  entry: AuditEntry
): Promise<void> {
  await prisma.auditEntry.create({ data: auditCreateData(ctx.tenantId, entry) });
}

export async function appendPlatformEvent(
  ctx: TenantContext,
  event: PlatformEvent
): Promise<void> {
  await prisma.platformEvent.create({ data: platformEventCreateData(ctx.tenantId, event) });
}
