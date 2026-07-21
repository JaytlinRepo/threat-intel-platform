// Full demo dataset — imported only by demo hydrate / seed scripts / tests.
// Keep this off the client store's static import graph so seed-expanded stays
// out of authenticated pages when NEXT_PUBLIC_DEMO_DATA=0.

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
import { SEED_EXPANDED_EVIDENCE, SEED_EXPANDED_INDICATORS } from "./seed-expanded";
import { seedTenantAssets } from "./seed-org-assets";
import { buildSeedIndicatorCveLinks } from "./seed-indicator-cve-links";
import { buildTenantCveStateFromLinks } from "./vulnerabilities/indicator-cve";
import type { TenantDataBundle } from "./tenant-bootstrap";

const defaultTenantFeatures = { consortiumHub: false as const };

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
  const demoIndicators = [...seedIndicators, ...SEED_EXPANDED_INDICATORS];
  const demoEvidence = [...seedEvidence, ...SEED_EXPANDED_EVIDENCE];
  const seedLinks = buildSeedIndicatorCveLinks();
  const {
    indicatorCveLinks,
    vulnerabilities,
    evidence: vulnEvidence,
  } = buildTenantCveStateFromLinks(demoIndicators, seedLinks, { trackedBy: "u_priya" });

  return rebaseDemoTimestampsToNow({
    users: seedUsers,
    indicators: demoIndicators,
    evidence: [...demoEvidence, ...vulnEvidence],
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
