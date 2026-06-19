import type { Evidence, Indicator } from "@/lib/types";

export interface ApiEvidenceClaim {
  id: string;
  claimType: string;
  claimSummary: string;
  sourceId: string;
  sourceConfidence: number;
  observedAt: string;
  assertedAt: string;
  signal: string;
}

export interface ApiIndicatorSummary {
  id: string;
  type: string;
  value: string;
  state: string;
  sensitivity: string;
  activityClass: string;
  tags: string[];
  description?: string;
  createdAt: string;
  updatedAt: string;
  evidenceCount: number;
}

export interface ApiIndicatorDetail extends ApiIndicatorSummary {
  threatGroupIds: string[];
  campaignIds: string[];
  mitreTechniques: string[];
  internalObservation: boolean;
  isMassScanner: boolean;
  evidence: ApiEvidenceClaim[];
}

export function toApiIndicatorSummary(
  indicator: Indicator,
  evidenceCount: number,
  updatedAt: string
): ApiIndicatorSummary {
  return {
    id: indicator.id,
    type: indicator.type,
    value: indicator.value,
    state: indicator.state,
    sensitivity: indicator.sensitivity,
    activityClass: indicator.activityClass,
    tags: indicator.tags,
    description: indicator.description,
    createdAt: indicator.createdAt,
    updatedAt,
    evidenceCount,
  };
}

export function toApiEvidenceClaim(row: Evidence): ApiEvidenceClaim {
  return {
    id: row.id,
    claimType: row.claimType,
    claimSummary: row.claimValue,
    sourceId: row.sourceId,
    sourceConfidence: row.sourceConfidence,
    observedAt: row.observedAt,
    assertedAt: row.assertedAt,
    signal: row.signal,
  };
}
