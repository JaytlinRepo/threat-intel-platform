import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { AuditEntry, Case, PlatformEvent } from "@/lib/types";
import { auditCreateData, caseCreateData, caseUpdateData, platformEventCreateData, toCase } from "../mappers";
import type { TenantContext } from "../types";

export async function createCase(
  ctx: TenantContext,
  input: { case: Case; auditEntry: AuditEntry; platformEvent: PlatformEvent }
): Promise<void> {
  await runInTransaction(async (tx) => {
    await tx.case.create({ data: caseCreateData(ctx.tenantId, input.case) });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    await tx.platformEvent.create({
      data: platformEventCreateData(ctx.tenantId, input.platformEvent),
    });
  });
}

export async function updateCase(
  ctx: TenantContext,
  input: {
    case: Case;
    auditEntry: AuditEntry;
    platformEvents: PlatformEvent[];
  }
): Promise<void> {
  await runInTransaction(async (tx) => {
    const existing = await tx.case.findFirst({
      where: { id: input.case.id, tenantId: ctx.tenantId },
    });
    if (!existing) return;

    await tx.case.update({
      where: { id: input.case.id },
      data: caseUpdateData(input.case),
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    for (const event of input.platformEvents) {
      await tx.platformEvent.create({
        data: platformEventCreateData(ctx.tenantId, event),
      });
    }
  });
}

export async function listCasesForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string }
): Promise<{
  rows: { case: Case; updatedAt: string }[];
  nextCursor?: string;
  hasMore: boolean;
}> {
  const limit = opts.limit;
  const rows = await getDb().case.findMany({
    where: { tenantId },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(opts.cursor
      ? { cursor: { id: opts.cursor }, skip: 1 }
      : {}),
  });

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  return {
    rows: page.map((row) => ({
      case: toCase(row),
      updatedAt: row.updatedAt.toISOString(),
    })),
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
    hasMore,
  };
}

export async function getCaseForApi(
  tenantId: string,
  caseId: string
): Promise<{ case: Case; updatedAt: string } | null> {
  const row = await getDb().case.findFirst({
    where: { id: caseId, tenantId },
  });
  if (!row) return null;
  return { case: toCase(row), updatedAt: row.updatedAt.toISOString() };
}
