/**
 * Durable OEM verdict store (Postgres + RLS). Sandbox stays in-process only.
 * Outcomes append to OemVerdictOutcome (no read-modify-write on payload).
 */

import { Prisma } from "@prisma/client";
import { getDb } from "@/lib/db/transaction-context";
import { withTenantContext } from "@/lib/db/tenant-context";
import type { OemVerdictProduct } from "./verdict-product";
import type { LookupAnalystOutcome } from "@/lib/ide/lookup-analyst-outcome";

export interface OemVerdictOutcome {
  verdictId: string;
  outcome: LookupAnalystOutcome;
  note?: string;
  reportedAt: string;
  reporterTenantId: string;
}

/** Sandbox-only memory (synthetic data; not billed). */
const sandboxVerdicts = new Map<string, { ownerTenantId: string; product: OemVerdictProduct }>();
const sandboxOutcomes: OemVerdictOutcome[] = [];

export function resetOemVerdictStoreForTests(): void {
  sandboxVerdicts.clear();
  sandboxOutcomes.length = 0;
}

function isSandboxTenant(tenantId: string): boolean {
  return tenantId.startsWith("tenant_sandbox_");
}

export async function putOemVerdict(
  ownerTenantId: string,
  product: OemVerdictProduct
): Promise<void> {
  if (isSandboxTenant(ownerTenantId)) {
    sandboxVerdicts.set(product.id, { ownerTenantId, product });
    return;
  }

  const observableKey = `${product.observable.type}:${product.observable.value}`;
  await withTenantContext(ownerTenantId, async () => {
    await getDb().oemVerdict.upsert({
      where: {
        tenantId_observableKey: {
          tenantId: ownerTenantId,
          observableKey,
        },
      },
      create: {
        id: product.id,
        tenantId: ownerTenantId,
        observableKey,
        type: product.observable.type,
        value: product.observable.value,
        payload: product as unknown as Prisma.InputJsonValue,
        score: product.verdict.score,
        engineVersion: product.engineVersion,
        computedAt: new Date(product.computedAt),
      },
      update: {
        id: product.id,
        payload: product as unknown as Prisma.InputJsonValue,
        score: product.verdict.score,
        engineVersion: product.engineVersion,
        computedAt: new Date(product.computedAt),
      },
    });
  });
}

export async function getOemVerdict(
  tenantId: string,
  id: string
): Promise<OemVerdictProduct | null> {
  if (isSandboxTenant(tenantId)) {
    const row = sandboxVerdicts.get(id);
    if (!row || row.ownerTenantId !== tenantId) return null;
    return row.product;
  }

  return withTenantContext(tenantId, async () => {
    const row = await getDb().oemVerdict.findFirst({
      where: { tenantId, id },
    });
    if (!row) return null;
    return row.payload as unknown as OemVerdictProduct;
  });
}

export async function recordOemVerdictOutcome(
  input: OemVerdictOutcome
): Promise<OemVerdictOutcome> {
  if (isSandboxTenant(input.reporterTenantId)) {
    const product = sandboxVerdicts.get(input.verdictId);
    if (!product || product.ownerTenantId !== input.reporterTenantId) {
      throw new Error("Verdict not found");
    }
    sandboxOutcomes.unshift(input);
    return input;
  }

  await withTenantContext(input.reporterTenantId, async () => {
    const row = await getDb().oemVerdict.findFirst({
      where: { tenantId: input.reporterTenantId, id: input.verdictId },
    });
    if (!row) throw new Error("Verdict not found");

    await getDb().oemVerdictOutcome.create({
      data: {
        tenantId: input.reporterTenantId,
        verdictId: input.verdictId,
        outcome: input.outcome,
        note: input.note ?? null,
        reportedAt: new Date(input.reportedAt),
        reporterTenantId: input.reporterTenantId,
      },
    });
  });
  return input;
}

export async function listOemVerdictOutcomes(
  tenantId: string,
  verdictId: string
): Promise<OemVerdictOutcome[]> {
  if (isSandboxTenant(tenantId)) {
    return sandboxOutcomes.filter(
      (o) => o.verdictId === verdictId && o.reporterTenantId === tenantId
    );
  }

  return withTenantContext(tenantId, async () => {
    const rows = await getDb().oemVerdictOutcome.findMany({
      where: { tenantId, verdictId },
      orderBy: { reportedAt: "asc" },
    });
    return rows.map((row) => ({
      verdictId: row.verdictId,
      outcome: row.outcome as LookupAnalystOutcome,
      note: row.note ?? undefined,
      reportedAt: row.reportedAt.toISOString(),
      reporterTenantId: row.reporterTenantId,
    }));
  });
}
