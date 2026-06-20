import { getDb, runInTransaction } from "@/lib/db/transaction-context";
import type { WebhookSubscription } from "@/lib/types";
import { toWebhookSubscription, webhookCreateData } from "../mappers";
import type { TenantContext } from "../types";

export async function listWebhooks(tenantId: string): Promise<WebhookSubscription[]> {
  const rows = await getDb().webhookSubscription.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(toWebhookSubscription);
}

export async function createWebhook(
  ctx: TenantContext,
  hook: WebhookSubscription,
  signingSecretHash: string
): Promise<WebhookSubscription> {
  const row = await getDb().webhookSubscription.create({
    data: webhookCreateData(ctx.tenantId, hook, signingSecretHash),
  });
  return toWebhookSubscription(row);
}

export async function removeWebhook(ctx: TenantContext, id: string): Promise<void> {
  await getDb().webhookSubscription.deleteMany({
    where: { id, tenantId: ctx.tenantId },
  });
}

export async function recordWebhookDelivery(
  tenantId: string,
  id: string,
  ok: boolean
): Promise<void> {
  const row = await getDb().webhookSubscription.findFirst({
    where: { id, tenantId },
  });
  if (!row) return;
  await getDb().webhookSubscription.update({
    where: { id },
    data: {
      lastDeliveredAt: new Date(),
      deliveriesLast24h: row.deliveriesLast24h + 1,
      failuresLast24h: ok ? row.failuresLast24h : row.failuresLast24h + 1,
      status: ok ? row.status : row.failuresLast24h + 1 >= 5 ? "failing" : row.status,
    },
  });
}
