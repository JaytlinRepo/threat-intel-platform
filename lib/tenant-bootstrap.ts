// Day-zero tenant bootstrap — empty production-shaped state vs full demo dataset.

import {
  seedAudit,
  seedAuditDestination,
  seedCampaigns,
  seedCases,
  seedDispositions,
  seedEvents,
  seedEvidence,
  seedIdpConfig,
  seedIndicators,
  seedIntegrations,
  seedIntegrationSyncEvents,
  seedIRs,
  seedServicePrincipals,
  seedSources,
  seedThreatGroups,
  seedUsers,
  seedWebhooks,
  seedSavedSearches,
  seedWatchlists,
} from "./seed";
import type {
  AuditDestination,
  AuditEntry,
  Campaign,
  Case,
  Disposition,
  Evidence,
  IdpConfig,
  Indicator,
  Integration,
  IntegrationSyncEvent,
  IntelligenceRequirement,
  PlatformEvent,
  SavedSearch,
  ServicePrincipal,
  Source,
  ThreatGroup,
  User,
  Watchlist,
  WebhookSubscription,
} from "./types";

export interface TenantDataBundle {
  users: User[];
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Source[];
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  intelligenceRequirements: IntelligenceRequirement[];
  cases: Case[];
  dispositions: Disposition[];
  audit: AuditEntry[];
  events: PlatformEvent[];
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  servicePrincipals: ServicePrincipal[];
  webhooks: WebhookSubscription[];
  savedSearches: SavedSearch[];
  watchlists: Watchlist[];
  auditDestination: AuditDestination;
  idpConfig: IdpConfig;
}

const emptyAuditDestination: AuditDestination = {
  id: "ad_unconfigured",
  kind: "azure_log_analytics",
  status: "never_configured",
  eventsLast24h: 0,
  failuresLast24h: 0,
  retentionDays: 365,
  configuredAt: new Date().toISOString(),
};

const emptyIdpConfig: IdpConfig = {
  kind: "entra_id",
  tenantOrDomain: "",
  scimEndpointConfigured: false,
  groupRoleMappings: [],
  pimEnabled: false,
  status: "never_configured",
};

/** Fresh tenant — users + IR templates + source catalog; no intel or connectors. */
export function createEmptyTenantData(): TenantDataBundle {
  return {
    users: seedUsers,
    indicators: [],
    evidence: [],
    sources: seedSources,
    threatGroups: [],
    campaigns: [],
    intelligenceRequirements: seedIRs,
    cases: [],
    dispositions: [],
    audit: [],
    events: [],
    integrations: [],
    integrationSyncEvents: [],
    servicePrincipals: [],
    webhooks: [],
    savedSearches: [],
    watchlists: [],
    auditDestination: emptyAuditDestination,
    idpConfig: emptyIdpConfig,
  };
}

/** Full demo dataset for sales / design-partner walkthroughs. */
export function createDemoTenantData(): TenantDataBundle {
  return {
    users: seedUsers,
    indicators: seedIndicators,
    evidence: seedEvidence,
    sources: seedSources,
    threatGroups: seedThreatGroups,
    campaigns: seedCampaigns,
    intelligenceRequirements: seedIRs,
    cases: seedCases,
    dispositions: seedDispositions,
    audit: seedAudit,
    events: seedEvents,
    integrations: seedIntegrations,
    integrationSyncEvents: seedIntegrationSyncEvents,
    servicePrincipals: seedServicePrincipals,
    webhooks: seedWebhooks,
    savedSearches: seedSavedSearches,
    watchlists: seedWatchlists,
    auditDestination: seedAuditDestination,
    idpConfig: seedIdpConfig,
  };
}

export function shouldBootstrapDemoData(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_DATA === "1";
}

export function resolveInitialTenantData(): TenantDataBundle {
  return shouldBootstrapDemoData() ? createDemoTenantData() : createEmptyTenantData();
}
