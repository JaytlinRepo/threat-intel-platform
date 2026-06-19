import type {
  AuditEntry,
  Case,
  Evidence,
  Indicator,
  Integration,
  IntegrationSyncEvent,
  PlatformEvent,
  ServicePrincipal,
  User,
  WebhookSubscription,
} from "@/lib/types";

/** Subset of tenant state stored in Postgres (v1 repository scope). */
export interface TenantCoreSnapshot {
  users: User[];
  indicators: Indicator[];
  evidence: Evidence[];
  cases: Case[];
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  events: PlatformEvent[];
  audit: AuditEntry[];
  servicePrincipals: ServicePrincipal[];
  webhooks: WebhookSubscription[];
}

export interface TenantContext {
  tenantId: string;
  actorId: string;
}
