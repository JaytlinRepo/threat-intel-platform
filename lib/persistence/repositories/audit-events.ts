import { prisma } from "@/lib/db/client";
import type { AuditEntry, PlatformEvent } from "@/lib/types";
import { auditCreateData, platformEventCreateData, toAuditEntry } from "../mappers";
import type { TenantContext } from "../types";

export async function appendAuditEntry(
  ctx: TenantContext,
  entry: AuditEntry
): Promise<void> {
  await prisma.auditEntry.create({ data: auditCreateData(ctx.tenantId, entry) });
}

export async function listAuditEntriesForApi(
  tenantId: string,
  opts: {
    limit: number;
    cursor?: string;
    actorId?: string;
  }
): Promise<{
  rows: AuditEntry[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await prisma.auditEntry.findMany({
    where: {
      tenantId,
      ...(opts.actorId ? { actorId: opts.actorId } : {}),
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take,
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;
  return {
    rows: page.map(toAuditEntry),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

export async function appendPlatformEvent(
  ctx: TenantContext,
  event: PlatformEvent
): Promise<void> {
  await prisma.platformEvent.create({ data: platformEventCreateData(ctx.tenantId, event) });
}
