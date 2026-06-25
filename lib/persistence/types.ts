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
  SavedSearch,
  Watchlist,
  ThreatGroup,
  Source,
  IntelligenceRequirement,
  Disposition,
  TenantAsset,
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
  savedSearches: SavedSearch[];
  watchlists: Watchlist[];
  threatGroups: ThreatGroup[];
  sources: Source[];
  intelligenceRequirements: IntelligenceRequirement[];
  dispositions: Disposition[];
  tenantAssets: TenantAsset[];
}

export interface TenantHydrationPayload {
  tenantId: string;
  tenantName: string;
  tenantSubscriptionId: string;
  tenantRegion: string;
  snapshot: TenantCoreSnapshot;
}

export interface TenantContext {
  tenantId: string;
  actorId: string;
}
