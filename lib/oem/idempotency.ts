/**
 * Durable Idempotency-Key store for live OEM writes. Sandbox skips idempotency.
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";

export interface IdempotencyRecord {
  status: number;
  body: unknown;
  createdAt: number;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const sandboxStore = new Map<string, IdempotencyRecord>();

export function resetOemIdempotencyForTests(): void {
  sandboxStore.clear();
}

function isSandboxTenant(tenantId: string): boolean {
  return tenantId.startsWith("tenant_sandbox_");
}

export async function getIdempotentResponse(
  tenantId: string,
  idempotencyKey: string
): Promise<IdempotencyRecord | null> {
  if (isSandboxTenant(tenantId)) {
    const record = sandboxStore.get(`${tenantId}|${idempotencyKey}`);
    if (!record) return null;
    if (Date.now() - record.createdAt > TTL_MS) {
      sandboxStore.delete(`${tenantId}|${idempotencyKey}`);
      return null;
    }
    return record;
  }

  return withTenantContext(tenantId, async () => {
    const row = await getDb().oemIdempotencyKey.findUnique({
      where: {
        tenantId_key: { tenantId, key: idempotencyKey },
      },
    });
    if (!row) return null;
    if (Date.now() - row.createdAt.getTime() > TTL_MS) {
      await getDb().oemIdempotencyKey.delete({ where: { id: row.id } });
      return null;
    }
    return {
      status: row.status,
      body: row.body,
      createdAt: row.createdAt.getTime(),
    };
  });
}

export async function putIdempotentResponse(
  tenantId: string,
  idempotencyKey: string,
  status: number,
  body: unknown
): Promise<void> {
  if (isSandboxTenant(tenantId)) {
    sandboxStore.set(`${tenantId}|${idempotencyKey}`, {
      status,
      body,
      createdAt: Date.now(),
    });
    return;
  }

  await withTenantContext(tenantId, async () => {
    await getDb().oemIdempotencyKey.upsert({
      where: {
        tenantId_key: { tenantId, key: idempotencyKey },
      },
      create: {
        tenantId,
        key: idempotencyKey,
        status,
        body: body as Prisma.InputJsonValue,
      },
      update: {
        status,
        body: body as Prisma.InputJsonValue,
      },
    });
  });
}
