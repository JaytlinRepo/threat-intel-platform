import { getDb } from "@/lib/db/transaction-context";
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
  // Atomic increment — avoids lost updates when concurrent deliveries race the
  // read-modify-write of deliveriesLast24h / failuresLast24h / status.
  // Right-hand expressions in Postgres UPDATE see the pre-update row, so
  // failuresLast24h + 1 is the post-increment value for the status flip.
  await getDb().$executeRaw`
    UPDATE "WebhookSubscription"
    SET
      "lastDeliveredAt" = NOW(),
      "deliveriesLast24h" = "deliveriesLast24h" + 1,
      "failuresLast24h" = CASE
        WHEN ${ok} THEN "failuresLast24h"
        ELSE "failuresLast24h" + 1
      END,
      "status" = CASE
        WHEN ${ok} THEN "status"
        WHEN "failuresLast24h" + 1 >= 5 THEN 'failing'
        ELSE "status"
      END
    WHERE "id" = ${id} AND "tenantId" = ${tenantId}
  `;
}
