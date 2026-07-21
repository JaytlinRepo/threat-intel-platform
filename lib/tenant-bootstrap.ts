// Day-zero tenant bootstrap — empty production-shaped state.
// Full demo dataset lives in lib/tenant-demo.ts so seed-expanded never enters
// the client store's static import graph when demo mode is off.

import { seedSources, seedUsers } from "./seed";
import { globexSeedUsers } from "./seed-globex";
import { demoDataEnabled } from "./demo-data-enabled";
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
  ClusterDefinition,
  ServicePrincipal,
  PersonalApiKey,
  Source,
  ThreatGroup,
  User,
  Watchlist,
  WebhookSubscription,
  TenantFeatures,
  TenantAsset,
  Workspace,
  WorkspaceObservation,
  Vulnerability,
  IndicatorCveLink,
} from "./types";

const defaultTenantFeatures: TenantFeatures = { consortiumHub: false };

export interface TenantDataBundle {
  users: User[];
  indicators: Indicator[];
  evidence: Evidence[];
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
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
  personalApiKeys: PersonalApiKey[];
  webhooks: WebhookSubscription[];
  savedSearches: SavedSearch[];
  clusterDefinitions: ClusterDefinition[];
  watchlists: Watchlist[];
  auditDestination: AuditDestination;
  idpConfig: IdpConfig;
  tenantFeatures: TenantFeatures;
  workspaces: Workspace[];
  workspaceObservations: WorkspaceObservation[];
  tenantAssets: TenantAsset[];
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

/** Fresh tenant — users + source catalog; no intel, connectors, or requirements. */
export function createEmptyTenantData(): TenantDataBundle {
  return {
    users: seedUsers,
    indicators: [],
    evidence: [],
    vulnerabilities: [],
    indicatorCveLinks: [],
    sources: seedSources,
    threatGroups: [],
    campaigns: [],
    intelligenceRequirements: [],
    cases: [],
    dispositions: [],
    audit: [],
    events: [],
    integrations: [],
    integrationSyncEvents: [],
    servicePrincipals: [],
    personalApiKeys: [],
    webhooks: [],
    savedSearches: [],
    clusterDefinitions: [],
    watchlists: [],
    auditDestination: emptyAuditDestination,
    idpConfig: emptyIdpConfig,
    tenantFeatures: { ...defaultTenantFeatures },
    workspaces: [],
    workspaceObservations: [],
    tenantAssets: [],
  };
}

export function shouldBootstrapDemoData(): boolean {
  return demoDataEnabled();
}

/**
 * Initial in-memory tenant for non-demo boots. Demo mode loads the full
 * dataset asynchronously via `loadDemoDataset` / DemoDataHydrator.
 */
export function resolveInitialTenantData(): TenantDataBundle {
  const base = createEmptyTenantData();
  if (!shouldBootstrapDemoData()) return base;
  const extraDemoUsers = globexSeedUsers.filter(
    (g) => !base.users.some((u) => u.id === g.id)
  );
  return { ...base, users: [...base.users, ...extraDemoUsers] };
}
