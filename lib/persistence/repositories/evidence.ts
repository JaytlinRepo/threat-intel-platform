/**
 * Evidence mutation surface — append-only except one-shot retraction stamps.
 */

import { getDb } from "@/lib/db/transaction-context";
import { toEvidence } from "@/lib/persistence/mappers";
import type { Evidence } from "@/lib/types";
import type { TenantContext } from "../types";

/** Stamp retractedAt once; claim body stays immutable (DB trigger enforces). */
export async function retractEvidence(
  ctx: TenantContext,
  input: { evidenceId: string; retractedBy: string; retractedAt?: Date }
): Promise<Evidence | null> {
  const existing = await getDb().evidence.findFirst({
    where: { id: input.evidenceId, tenantId: ctx.tenantId },
  });
  if (!existing || existing.retractedAt) return existing ? toEvidence(existing) : null;

  const updated = await getDb().evidence.update({
    where: { id: input.evidenceId },
    data: {
      retractedAt: input.retractedAt ?? new Date(),
      retractedBy: input.retractedBy,
    },
  });
  return toEvidence(updated);
}
