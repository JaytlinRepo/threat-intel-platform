import type { Case } from "@/lib/types";

export interface ApiCaseSummary {
  id: string;
  title: string;
  status: string;
  severity: string;
  indicatorIds: string[];
  assigneeId?: string;
  createdAt: string;
  updatedAt: string;
}

export function toApiCaseSummary(row: Case, updatedAt: string): ApiCaseSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    severity: row.severity,
    indicatorIds: row.indicatorIds,
    assigneeId: row.assignedTo,
    createdAt: row.createdAt,
    updatedAt,
  };
}
