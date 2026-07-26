/**
 * Durable OEM batch jobs (Postgres). Sandbox uses in-process memory only.
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { OemVerdictProduct } from "./verdict-product";

export type OemBatchStatus = "queued" | "running" | "completed" | "failed";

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
    return job;
  }

  return withTenantContext(tenantId, async () => {
    const row = await getDb().oemBatchJob.findFirst({
      where: { id: batchId, tenantId },
    });
    return row ? rowToJob(row) : null;
  });
}

export async function updateOemBatchJob(
  tenantId: string,
  batchId: string,
  patch: Partial<Pick<OemBatchJob, "status" | "results" | "error" | "completedAt">>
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
        ...(patch.status ? { status: patch.status } : {}),
        ...(patch.results
          ? { results: patch.results as unknown as Prisma.InputJsonValue }
          : {}),
        ...(patch.error !== undefined ? { error: patch.error } : {}),
        ...(patch.completedAt
          ? { completedAt: new Date(patch.completedAt) }
          : {}),
      },
    });
    return rowToJob(row);
  });
}
