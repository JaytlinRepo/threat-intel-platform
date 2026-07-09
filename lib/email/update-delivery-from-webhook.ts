import { getDb } from "@/lib/db/transaction-context";
import { isDatabaseConfigured } from "@/lib/db/config";
import type { Prisma } from "@prisma/client";

export async function updateEmailDeliveryFromWebhook(input: {
  providerId: string;
  status: string;
  error?: string;
  webhookType: string;
  webhookAt: string;
}): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;

  const row = await getDb().emailDelivery.findFirst({
    where: { providerId: input.providerId },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return false;

  const priorMetadata =
    row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)
      ? (row.metadata as Record<string, unknown>)
      : {};

  await getDb().emailDelivery.update({
    where: { id: row.id },
    data: {
      status: input.status,
      error: input.error ?? row.error,
      metadata: {
        ...priorMetadata,
        lastWebhook: {
          type: input.webhookType,
          at: input.webhookAt,
        },
      } as Prisma.InputJsonValue,
    },
  });

  return true;
}
