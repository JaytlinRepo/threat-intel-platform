/**
 * In-process OEM verdict registry (id → product) for GET and outcome write-back.
 * Always scoped by ownerTenantId — never return cross-tenant rows.
 */

import type { OemVerdictProduct } from "./verdict-product";
import type { LookupAnalystOutcome } from "@/lib/ide/lookup-analyst-outcome";

export interface StoredOemVerdict {
  ownerTenantId: string;
  product: OemVerdictProduct;
}

export interface OemVerdictOutcome {
  verdictId: string;
  outcome: LookupAnalystOutcome;
  note?: string;
  reportedAt: string;
  reporterTenantId: string;
}

const verdicts = new Map<string, StoredOemVerdict>();
const outcomes: OemVerdictOutcome[] = [];

export function resetOemVerdictStoreForTests(): void {
  verdicts.clear();
  outcomes.length = 0;
}

export function putOemVerdict(ownerTenantId: string, product: OemVerdictProduct): void {
  verdicts.set(product.id, { ownerTenantId, product });
}

/** Tenant-scoped lookup — returns null when missing or owned by another tenant. */
export function getOemVerdict(
  tenantId: string,
  id: string
): OemVerdictProduct | null {
  const row = verdicts.get(id);
  if (!row || row.ownerTenantId !== tenantId) return null;
  return row.product;
}

export function recordOemVerdictOutcome(input: OemVerdictOutcome): OemVerdictOutcome {
  outcomes.unshift(input);
  return input;
}

export function listOemVerdictOutcomes(
  tenantId: string,
  verdictId: string
): OemVerdictOutcome[] {
  const product = getOemVerdict(tenantId, verdictId);
  if (!product) return [];
  return outcomes.filter(
    (o) => o.verdictId === verdictId && o.reporterTenantId === tenantId
  );
}
