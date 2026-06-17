import type {
  AuditEntry,
  Case,
  Evidence,
  Indicator,
  Integration,
  IntegrationSyncEvent,
  PlatformEvent,
} from "@/lib/types";

/** Subset of tenant state stored in Postgres (v1 repository scope). */
export interface TenantCoreSnapshot {
  indicators: Indicator[];
  evidence: Evidence[];
  cases: Case[];
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  events: PlatformEvent[];
  audit: AuditEntry[];
}

export interface TenantContext {
  tenantId: string;
  actorId: string;
}
