import { prisma } from "@/lib/db/client";
import { isDatabaseConfigured } from "@/lib/db/config";
import {
  ingestEnrichMaxAttempts,
  ingestEnrichRetryMinutes,
  isIngestAutoEnrichEnabled,
} from "@/lib/enrichment/ingest-auto-enrich-config";

export type PendingEnrichmentReason =
  | "feed_ingest"
  | "siem_auto_create"
  | "bulk_submit";

type MemoryRow = {
  tenantId: string;
  indicatorId: string;
  reason: PendingEnrichmentReason;
  attempts: number;
  nextAttemptAt: number;
  lastError?: string;
};

const memoryQueue = new Map<string, MemoryRow>();

function memoryKey(tenantId: string, indicatorId: string): string {
  return `${tenantId}:${indicatorId}`;
}

export function isPendingEnrichmentPersistenceAvailable(): boolean {
  return isDatabaseConfigured();
}

/** Enqueue newly created indicators for background cross-vendor enrichment. */
export async function enqueuePendingIndicatorEnrichments(input: {
  tenantId: string;
  indicatorIds: string[];
  reason?: PendingEnrichmentReason;
}): Promise<number> {
  const reason = input.reason ?? "feed_ingest";
  // Analyst bulk submit always enqueues; feed/SIEM still respect the ingest flag.
  if (reason !== "bulk_submit" && !isIngestAutoEnrichEnabled()) return 0;
  const ids = [...new Set(input.indicatorIds.filter(Boolean))];
  if (ids.length === 0) return 0;

  if (!isDatabaseConfigured()) {
    for (const indicatorId of ids) {
      const key = memoryKey(input.tenantId, indicatorId);
      if (!memoryQueue.has(key)) {
        memoryQueue.set(key, {
          tenantId: input.tenantId,
          indicatorId,
          reason,
          attempts: 0,
          nextAttemptAt: Date.now(),
        });
      }
    }
    return ids.length;
  }

  let enqueued = 0;
  for (const indicatorId of ids) {
    try {
      await prisma.pendingIndicatorEnrichment.upsert({
        where: {
          tenantId_indicatorId: {
            tenantId: input.tenantId,
            indicatorId,
          },
        },
        create: {
          tenantId: input.tenantId,
          indicatorId,
          reason,
        },
        update: {
          // Keep existing attempts; refresh nextAttemptAt if previously deferred far out.
          nextAttemptAt: new Date(),
          lastError: null,
        },
      });
      enqueued += 1;
    } catch {
      // Indicator may have been deleted; skip.
    }
  }
  return enqueued;
}

export type ClaimedPendingEnrichment = {
  id: string;
  tenantId: string;
  indicatorId: string;
  reason: string;
  attempts: number;
};

export async function claimPendingIndicatorEnrichments(
  limit: number,
  options?: { reasons?: PendingEnrichmentReason[] }
): Promise<ClaimedPendingEnrichment[]> {
  const now = new Date();
  const maxAttempts = ingestEnrichMaxAttempts();
  const reasons = options?.reasons;

  if (!isDatabaseConfigured()) {
    const due = [...memoryQueue.values()]
      .filter(
        (row) =>
          row.nextAttemptAt <= Date.now() &&
          row.attempts < maxAttempts &&
          (!reasons || reasons.includes(row.reason))
      )
      .sort((a, b) => a.nextAttemptAt - b.nextAttemptAt)
      .slice(0, limit);
    return due.map((row) => ({
      id: memoryKey(row.tenantId, row.indicatorId),
      tenantId: row.tenantId,
      indicatorId: row.indicatorId,
      reason: row.reason,
      attempts: row.attempts,
    }));
  }

  const rows = await prisma.pendingIndicatorEnrichment.findMany({
    where: {
      nextAttemptAt: { lte: now },
      attempts: { lt: maxAttempts },
      ...(reasons ? { reason: { in: reasons } } : {}),
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
  });
  return rows.map((row) => ({
    id: row.id,
    tenantId: row.tenantId,
    indicatorId: row.indicatorId,
    reason: row.reason,
    attempts: row.attempts,
  }));
}

export async function completePendingIndicatorEnrichment(
  id: string
): Promise<void> {
  if (!isDatabaseConfigured()) {
    memoryQueue.delete(id);
    return;
  }
  await prisma.pendingIndicatorEnrichment.delete({ where: { id } }).catch(() => undefined);
}

export async function deferPendingIndicatorEnrichment(input: {
  id: string;
  attempts: number;
  error: string;
  retryAfterMs?: number;
}): Promise<void> {
  const retryMs =
    input.retryAfterMs ?? ingestEnrichRetryMinutes() * 60_000;
  const nextAttemptAt = new Date(Date.now() + retryMs);

  if (!isDatabaseConfigured()) {
    const row = memoryQueue.get(input.id);
    if (!row) return;
    row.attempts = input.attempts;
    row.nextAttemptAt = nextAttemptAt.getTime();
    row.lastError = input.error.slice(0, 500);
    return;
  }

  await prisma.pendingIndicatorEnrichment
    .update({
      where: { id: input.id },
      data: {
        attempts: input.attempts,
        nextAttemptAt,
        lastError: input.error.slice(0, 500),
      },
    })
    .catch(() => undefined);
}

/** Test helper. */
export function resetMemoryPendingEnrichmentQueueForTests(): void {
  memoryQueue.clear();
}
