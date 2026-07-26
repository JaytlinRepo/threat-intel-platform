/**
 * Async OEM batch jobs — submit / poll / retrieve.
 * In-process job table for the prototype; replace with durable queue later.
 */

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

const jobs = new Map<string, OemBatchJob>();

export function resetOemBatchesForTests(): void {
  jobs.clear();
}

export function createOemBatchJob(input: {
  tenantId: string;
  items: OemBatchItemInput[];
}): OemBatchJob {
  const now = new Date().toISOString();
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
  jobs.set(id, job);
  return job;
}

export function getOemBatchJob(tenantId: string, batchId: string): OemBatchJob | null {
  const job = jobs.get(batchId);
  if (!job || job.tenantId !== tenantId) return null;
  return job;
}

export function updateOemBatchJob(
  batchId: string,
  patch: Partial<Pick<OemBatchJob, "status" | "results" | "error" | "completedAt">>
): OemBatchJob | null {
  const job = jobs.get(batchId);
  if (!job) return null;
  const next: OemBatchJob = {
    ...job,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  jobs.set(batchId, next);
  return next;
}

export function listOemBatchJobs(tenantId: string): OemBatchJob[] {
  return [...jobs.values()].filter((j) => j.tenantId === tenantId);
}
