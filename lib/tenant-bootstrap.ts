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
  seedPersonalApiKeys,
  seedSources,
  seedThreatGroups,
  seedUsers,
  seedWebhooks,
  seedSavedSearches,
  seedClusterDefinitions,
  seedWatchlists,
} from "./seed";
import { globexSeedUsers } from "./seed-globex";
import { demoDataEnabled } from "./demo-data-enabled";
import { seedTenantAssets } from "./seed-org-assets";
import { buildSeedIndicatorCveLinks } from "./seed-indicator-cve-links";
import { buildTenantCveStateFromLinks } from "./vulnerabilities/indicator-cve";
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

const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

/** Shift every ISO instant in the demo bundle so the newest indicator is "now". */
function rebaseDemoTimestampsToNow(bundle: TenantDataBundle): TenantDataBundle {
  let newestCreatedAt = 0;
  for (const indicator of bundle.indicators) {
    const t = Date.parse(indicator.createdAt);
    if (Number.isFinite(t) && t > newestCreatedAt) newestCreatedAt = t;
  }
  if (newestCreatedAt === 0) return bundle;

  const deltaMs = Date.now() - newestCreatedAt;
  if (Math.abs(deltaMs) < 60_000) return bundle;

  const shift = (value: unknown): unknown => {
    if (typeof value === "string" && ISO_INSTANT_RE.test(value)) {
      const t = Date.parse(value);
      return Number.isFinite(t) ? new Date(t + deltaMs).toISOString() : value;
    }
    if (Array.isArray(value)) return value.map(shift);
    if (value && typeof value === "object") {
      const next: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        next[key] = shift(nested);
      }
      return next;
    }
    return value;
  };

  return shift(bundle) as TenantDataBundle;
}

/** Full demo dataset for sales / design-partner walkthroughs. */
export function createDemoTenantData(): TenantDataBundle {
  const seedLinks = buildSeedIndicatorCveLinks();
  const {
    indicatorCveLinks,
    vulnerabilities,
    evidence: vulnEvidence,
  } = buildTenantCveStateFromLinks(seedIndicators, seedLinks, { trackedBy: "u_priya" });

  return rebaseDemoTimestampsToNow({
    users: seedUsers,
    indicators: seedIndicators,
    evidence: [...seedEvidence, ...vulnEvidence],
    vulnerabilities,
    indicatorCveLinks,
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
    personalApiKeys: seedPersonalApiKeys,
    webhooks: seedWebhooks,
    savedSearches: seedSavedSearches,
    clusterDefinitions: seedClusterDefinitions,
    watchlists: seedWatchlists,
    auditDestination: seedAuditDestination,
    idpConfig: seedIdpConfig,
    tenantFeatures: { ...defaultTenantFeatures },
    workspaces: [],
    workspaceObservations: [],
    tenantAssets: seedTenantAssets,
  });
}

export function shouldBootstrapDemoData(): boolean {
  return demoDataEnabled();
}

export function resolveInitialTenantData(): TenantDataBundle {
  const base = shouldBootstrapDemoData() ? createDemoTenantData() : createEmptyTenantData();
  const extraDemoUsers = globexSeedUsers.filter(
    (g) => !base.users.some((u) => u.id === g.id)
  );
  return { ...base, users: [...base.users, ...extraDemoUsers] };
}
