/**
 * Durable OEM batch jobs (Postgres). Sandbox uses in-process memory only.
 * Stuck `running` jobs are reaped on poll so a dead worker cannot leave them forever.
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { OemVerdictProduct } from "./verdict-product";

export type OemBatchStatus = "queued" | "running" | "completed" | "failed";

/** After this stall with status=running, poll marks the job failed for resubmit. */
export const OEM_BATCH_STUCK_MS = 15 * 60 * 1000;

export const OEM_BATCH_STUCK_ERROR =
  "Batch worker lost after stall; resubmit the batch.";

export interface OemBatchItemInput {
  type: string;
  value: string;
}

export interface OemBatchJob {
  id: string;
  tenantId: string;
  status: OemBatchStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  items: OemBatchItemInput[];
  results: OemVerdictProduct[];
  error: string | null;
}

export type OemBatchJobPatch = Partial<
  Pick<OemBatchJob, "status" | "results" | "error" | "completedAt">
>;

const sandboxJobs = new Map<string, OemBatchJob>();

export function resetOemBatchesForTests(): void {
  sandboxJobs.clear();
}

function isSandboxTenant(tenantId: string): boolean {
  return tenantId.startsWith("tenant_sandbox_");
}

function rowToJob(row: {
  id: string;
  tenantId: string;
  status: string;
  items: unknown;
  results: unknown;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}): OemBatchJob {
  return {
    id: row.id,
    tenantId: row.tenantId,
    status: row.status as OemBatchStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
    items: row.items as OemBatchItemInput[],
    results: (row.results as OemVerdictProduct[] | null) ?? [],
    error: row.error,
  };
}

export function isOemBatchStuck(
  job: Pick<OemBatchJob, "status" | "updatedAt">,
  nowMs = Date.now(),
  stuckMs = OEM_BATCH_STUCK_MS
): boolean {
  if (job.status !== "running") return false;
  const updatedMs = Date.parse(job.updatedAt);
  if (Number.isNaN(updatedMs)) return true;
  return nowMs - updatedMs >= stuckMs;
}

/**
 * Conditionally fail a stuck running job. Live path uses updateMany guarded by
 * status=running AND updatedAt < cutoff so a concurrent heartbeat wins.
 */
async function reapStuckJobIfNeeded(
  tenantId: string,
  job: OemBatchJob
): Promise<OemBatchJob> {
  if (!isOemBatchStuck(job)) return job;

  const nowMs = Date.now();
  const cutoff = new Date(nowMs - OEM_BATCH_STUCK_MS);
  const completedAt = new Date(nowMs).toISOString();

  if (isSandboxTenant(tenantId)) {
    const current = sandboxJobs.get(job.id);
    if (!current || current.tenantId !== tenantId) return job;
    if (!isOemBatchStuck(current, nowMs)) return current;
    return (
      (await updateOemBatchJob(tenantId, job.id, {
        status: "failed",
        error: OEM_BATCH_STUCK_ERROR,
        completedAt,
      })) ?? { ...current, status: "failed", error: OEM_BATCH_STUCK_ERROR, completedAt }
    );
  }

  return withTenantContext(tenantId, async () => {
    await getDb().oemBatchJob.updateMany({
      where: {
        id: job.id,
        tenantId,
        status: "running",
        updatedAt: { lt: cutoff },
      },
      data: {
        status: "failed",
        error: OEM_BATCH_STUCK_ERROR,
        completedAt: new Date(nowMs),
      },
    });
    const row = await getDb().oemBatchJob.findFirst({
      where: { id: job.id, tenantId },
    });
    return row ? rowToJob(row) : job;
  });
}

export async function createOemBatchJob(input: {
  tenantId: string;
  items: OemBatchItemInput[];
}): Promise<OemBatchJob> {
  const now = new Date().toISOString();
  if (isSandboxTenant(input.tenantId)) {
    const id = `batch_${Math.random().toString(36).slice(2, 12)}`;
    const job: OemBatchJob = {
      id,
      tenantId: input.tenantId,
      status: "queued",
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      items: input.items,
      results: [],
      error: null,
    };
    sandboxJobs.set(id, job);
    return job;
  }

  return withTenantContext(input.tenantId, async () => {
    const row = await getDb().oemBatchJob.create({
      data: {
        tenantId: input.tenantId,
        status: "queued",
        items: input.items as unknown as Prisma.InputJsonValue,
      },
    });
    return rowToJob(row);
  });
}

export async function getOemBatchJob(
  tenantId: string,
  batchId: string
): Promise<OemBatchJob | null> {
  if (isSandboxTenant(tenantId)) {
    const job = sandboxJobs.get(batchId);
    if (!job || job.tenantId !== tenantId) return null;
    return reapStuckJobIfNeeded(tenantId, job);
  }

  return withTenantContext(tenantId, async () => {
    const row = await getDb().oemBatchJob.findFirst({
      where: { id: batchId, tenantId },
    });
    if (!row) return null;
    return reapStuckJobIfNeeded(tenantId, rowToJob(row));
  });
}

export async function updateOemBatchJob(
  tenantId: string,
  batchId: string,
  patch: OemBatchJobPatch
): Promise<OemBatchJob | null> {
  if (isSandboxTenant(tenantId)) {
    const job = sandboxJobs.get(batchId);
    if (!job || job.tenantId !== tenantId) return null;
    const next: OemBatchJob = {
      ...job,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    sandboxJobs.set(batchId, next);
    return next;
  }

  return withTenantContext(tenantId, async () => {
    const row = await getDb().oemBatchJob.update({
      where: { id: batchId },
      data: {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.results !== undefined
          ? { results: patch.results as unknown as Prisma.InputJsonValue }
          : {}),
        ...(patch.error !== undefined ? { error: patch.error } : {}),
        ...(patch.completedAt !== undefined
          ? {
              completedAt: patch.completedAt
                ? new Date(patch.completedAt)
                : null,
            }
          : {}),
      },
    });
    return rowToJob(row);
  });
}
