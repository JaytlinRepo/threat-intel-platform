import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { AuditEntry, ThreatGroup } from "@/lib/types";
import { auditCreateData, threatGroupUpdateData, toThreatGroup } from "../mappers";
import type { TenantContext } from "../types";

export async function listThreatGroupsForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string }
): Promise<{
  rows: ThreatGroup[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().threatGroup.findMany({
    where: {
      tenantId,
      ...(opts.cursor ? { id: { lt: opts.cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take,
  });

  const hasMore = rows.length > opts.limit;
  const page = hasMore ? rows.slice(0, opts.limit) : rows;

  return {
    rows: page.map(toThreatGroup),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

export async function getThreatGroupForApi(
  tenantId: string,
  id: string
): Promise<ThreatGroup | null> {
  const row = await getDb().threatGroup.findFirst({
    where: { id, tenantId },
  });
  return row ? toThreatGroup(row) : null;
}

export async function updateThreatGroup(
  ctx: TenantContext,
  group: ThreatGroup
): Promise<ThreatGroup | null> {
  const existing = await getDb().threatGroup.findFirst({
    where: { id: group.id, tenantId: ctx.tenantId },
  });
  if (!existing) return null;

  const row = await getDb().threatGroup.update({
    where: { id: group.id },
    data: threatGroupUpdateData(group),
  });
  return toThreatGroup(row);
}

export async function updateThreatGroupForApi(
  ctx: TenantContext,
  input: { group: ThreatGroup; auditEntry: AuditEntry }
): Promise<ThreatGroup | null> {
  return runInTransaction(async (tx) => {
    const existing = await tx.threatGroup.findFirst({
      where: { id: input.group.id, tenantId: ctx.tenantId },
    });
    if (!existing) return null;

    const row = await tx.threatGroup.update({
      where: { id: input.group.id },
      data: threatGroupUpdateData(input.group),
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    return toThreatGroup(row);
  });
}
