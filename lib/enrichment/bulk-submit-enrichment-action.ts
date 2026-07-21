"use server";

import { enqueuePendingIndicatorEnrichments } from "@/lib/enrichment/pending-ingest-enrichment-queue";
import { resolvePersistenceContext } from "@/lib/auth/resolve-tenant";
import { canEdit, type UserPermissionSlice } from "@/lib/rbac";
import type { Role } from "@/lib/types";
import { userFacingError } from "@/lib/user-facing-errors";

/**
 * Persist bulk/report-submit IOCs onto the pending enrichment outbox when the
 * DB is configured. Client-side queue still enriches immediately in-session.
 */
export async function enqueueBulkSubmitEnrichmentAction(input: {
  role: Role;
  actorId: string;
  tenantId?: string;
  canRead?: boolean;
  canEdit?: boolean;
  canSubmitIndicators?: boolean;
  indicatorIds: string[];
}): Promise<{ enqueued: number }> {
  const permissions: UserPermissionSlice = {
    role: input.role,
    canRead: input.canRead,
    canEdit: input.canEdit,
    canSubmitIndicators: input.canSubmitIndicators,
  };
  if (!canEdit(permissions)) {
    throw new Error(userFacingError("Permission denied", "permission"));
  }

  const ids = [...new Set(input.indicatorIds.filter(Boolean))];
  if (ids.length === 0) return { enqueued: 0 };

  try {
    const ctx = await resolvePersistenceContext({
      actorId: input.actorId,
      tenantId: input.tenantId,
    });
    const enqueued = await enqueuePendingIndicatorEnrichments({
      tenantId: ctx.tenantId,
      indicatorIds: ids,
      reason: "bulk_submit",
    });
    return { enqueued };
  } catch {
    // Persistence off or tenant unresolved — client queue covers the session.
    return { enqueued: 0 };
  }
}
