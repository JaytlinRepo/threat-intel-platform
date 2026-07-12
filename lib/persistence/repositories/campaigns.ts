import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { AuditEntry, Campaign } from "@/lib/types";
import { auditCreateData, toCampaign } from "../mappers";
import type { TenantContext } from "../types";

export async function listCampaignsForApi(
  tenantId: string,
  opts: { limit: number; cursor?: string }
): Promise<{
  rows: Campaign[];
  hasMore: boolean;
  nextCursor?: string;
}> {
  const take = opts.limit + 1;
  const rows = await getDb().campaign.findMany({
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
    rows: page.map(toCampaign),
    hasMore,
    nextCursor: hasMore ? page[page.length - 1]!.id : undefined,
  };
}

export async function getCampaignForApi(
  tenantId: string,
  id: string
): Promise<Campaign | null> {
  const row = await getDb().campaign.findFirst({ where: { id, tenantId } });
  return row ? toCampaign(row) : null;
}

export async function updateCampaign(
  ctx: TenantContext,
  input: { campaign: Campaign; auditEntry: AuditEntry }
): Promise<Campaign | null> {
  return runInTransaction(async (tx) => {
    const existing = await tx.campaign.findFirst({
      where: { id: input.campaign.id, tenantId: ctx.tenantId },
    });
    if (!existing) return null;

    const row = await tx.campaign.update({
      where: { id: input.campaign.id },
      data: { payload: JSON.parse(JSON.stringify(input.campaign)) },
    });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    return toCampaign(row);
  });
}

export async function deleteCampaign(
  ctx: TenantContext,
  input: { campaignId: string; auditEntry: AuditEntry }
): Promise<boolean> {
  return runInTransaction(async (tx) => {
    const existing = await tx.campaign.findFirst({
      where: { id: input.campaignId, tenantId: ctx.tenantId },
    });
    if (!existing) return false;

    await tx.campaign.delete({ where: { id: input.campaignId } });
    await tx.auditEntry.create({ data: auditCreateData(ctx.tenantId, input.auditEntry) });
    return true;
  });
}
