import type { AuditEntry } from "@/lib/types";

export interface ApiAuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorKind: string;
  action: string;
  resourceKind: string;
  resourceId: string;
  justification?: string;
}

export function toApiAuditEntry(row: AuditEntry): ApiAuditEntry {
  return {
    id: row.id,
    at: row.at,
    actorId: row.actorId,
    actorKind: row.actorKind,
    action: row.action,
    resourceKind: row.resourceKind,
    resourceId: row.resourceId,
    justification: row.justification,
  };
}
