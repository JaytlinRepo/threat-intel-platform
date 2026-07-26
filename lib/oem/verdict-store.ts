/**
 * Durable OEM verdict store (Postgres + RLS). Sandbox stays in-process only.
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
  // Outcomes ride on the verdict row for now (append into payload.outcomes via
  // a side table would be next). Persist as Json metadata on a dedicated note
  // by storing alongside sandbox list for sandbox; for live, append to payload.
  if (isSandboxTenant(input.reporterTenantId)) {
    sandboxOutcomes.unshift(input);
    return input;
  }

  await withTenantContext(input.reporterTenantId, async () => {
    const row = await getDb().oemVerdict.findFirst({
      where: { tenantId: input.reporterTenantId, id: input.verdictId },
    });
    if (!row) throw new Error("Verdict not found");
    const product = row.payload as unknown as OemVerdictProduct & {
      outcomes?: OemVerdictOutcome[];
    };
    const outcomes = [...(product.outcomes ?? []), input];
    await getDb().oemVerdict.update({
      where: { id: row.id },
      data: {
        payload: { ...product, outcomes } as unknown as Prisma.InputJsonValue,
      },
    });
  });
  return input;
}
