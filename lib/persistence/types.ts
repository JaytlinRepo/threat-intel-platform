import type {
  AuditEntry,
  Campaign,
  Case,
  Disposition,
  Evidence,
  Indicator,
  IndicatorCveLink,
  Integration,
  IntegrationSyncEvent,
  IntelligenceRequirement,
  PlatformEvent,
  ServicePrincipal,
  SavedSearch,
  Source,
  TenantAsset,
  ThreatGroup,
  User,
  Vulnerability,
  Watchlist,
  WebhookSubscription,
  Workspace,
  WorkspaceObservation,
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
  workspaces: Workspace[];
  workspaceObservations: WorkspaceObservation[];
  campaigns: Campaign[];
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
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
