// Zustand store — in-memory session state. Holds seeded data plus session mutations
// (new submissions, role switch, audit appends). Resets on full reload.

import { useMemo } from "react";
import { create } from "zustand";
import { DEFAULT_DEMO_USER_ID } from "@/lib/demo-session";
import { TENANT_ACME } from "@/lib/tenants/registry";
import { normalizeIndicatorTag } from "@/lib/indicator-curation";
import {
  canonicalizeIndicator,
  canonicalizeWorkspaceObservation,
  indicatorLookupKey,
  normalizeIndicatorValue,
  workspaceObservationLookupKey,
} from "@/lib/indicator-normalize";
import { sourceIdForKind } from "@/lib/integration-catalog";
import {
  loadIndicatorReports,
  saveIndicatorReports,
} from "@/lib/indicator-report-storage";
import {
  loadSourceDocuments,
  saveSourceDocuments,
} from "@/lib/source-document-storage";
import type {
  AuditDestination,
  AuditEntry,
  BypassCause,
  Case,
  ControlKind,
  Disposition,
  DispositionOutcome,
  Evidence,
  IdpConfig,
  Indicator,
  Integration,
  IntegrationKind,
  IntegrationSyncEvent,
  IntelligenceRequirement,
  PlatformEvent,
  Role,
  PersonalApiKey,
  ServicePrincipal,
  Source,
  SourceDocument,
  ThreatGroup,
  User,
  Campaign,
  WebhookSubscription,
  SavedSearch,
  ClusterDefinition,
  Watchlist,
  TenantFeatures,
  TenantAsset,
  Workspace,
  WorkspaceObservation,
  Vulnerability,
  IndicatorCveLink,
  IndicatorCveLinkSource,
  IndicatorCveRelationshipType,
} from "./types";
import { appendEvent } from "./events";
import { applyEnrichmentToIndicator } from "./enrichment/apply";
import type { TenantHydrationPayload } from "./persistence/types";
import {
  syncApplyIndicatorEnrichment,
  syncAppendAudit,
  syncAppendEvent,
  syncRecordDisposition,
  syncCreateCase,
  syncCreateIntegration,
  syncIngestNormalizedClaims,
  syncPromoteIndicator,
  syncDeprecateIndicator,
  syncReplaceIntegration,
  syncSubmitIndicator,
  syncUpdateCase,
  syncUpdateIndicator,
  syncUpdateUserProfile,
  syncUpdateUserPermissions,
  syncCreateServicePrincipal,
  syncRevokeServicePrincipal,
  syncCreateWebhook,
  syncRemoveWebhook,
  syncCreateSavedSearch,
  syncRemoveSavedSearch,
  syncCreateWatchlist,
  syncRemoveWatchlist,
  syncCreateIntelligenceRequirement,
  syncUpdateIntelligenceRequirement,
  syncUpdateThreatGroup,
} from "./persistence/store-sync";
import { createEmptyTenantData } from "./tenant-bootstrap";
import {
  createIntegrationFromCatalog,
  getCatalogEntry,
} from "./integration-catalog";
import { HUB_DEMO_WORKSPACES, buildHubDemoObservations } from "./hub-seed";
import { inferWorkspaceFromId } from "./consortium-hub";
import {
  INTELLIGENCE_PREVIEW,
  isIntelligenceSurfaceEmpty,
} from "./intelligence-preview";
import {
  seedsIntelligenceFromWorkbench,
  workbenchPreviewPatch,
} from "./workbench-preview";
import { applyNormalizedClaims } from "./connectors/apply-normalized-claims";
import {
  applyWorkspaceObservationScoring,
  localTenantWorkspaceIds,
  makeProvisionalIndicatorFromObservation,
  workspaceObservationAffectsTenantScoring,
} from "./connectors/apply-workspace-observation-scoring";
import { mapNativeBypassCause } from "./connectors/bypass-cause-map";
import { applyTenantAssets } from "./connectors/apply-tenant-assets";
import { indexEvidenceByIndicatorId } from "./evidence-index";
import { reconcileIndicatorTenantSignals } from "./connectors/ingest-scoring";
import {
  buildIntelligenceRequirement,
  type IntelligenceRequirementInput,
} from "./ir-admin";
import { loadPlatformFeedSeed } from "./platform-feeds/registry";
import { mergeVulnerabilityEvidence, materializeVulnerabilityEvidence } from "./platform-feeds/materialize";
import { syncPlatformFeeds as runPlatformFeedSync } from "./platform-feeds/sync";
import type { PlatformFeedSyncSummary } from "./platform-feeds/types";
import { isValidCveId, normalizeCveId } from "./platform-feeds/cve-id";
import {
  linkCveToIndicatorInMemory,
  syncInferredCveLinksForIndicator,
} from "./vulnerabilities/indicator-cve";
import {
  applyConnectorCveLinksForIndicator,
  inferSameIncidentCveLink,
} from "./vulnerabilities/connector-cve-ingest";
import { distinctCveIdsFromLinks } from "./vulnerabilities/cve-links";

function applyIndicatorCveLinkage(
  state: Pick<
    StoreState,
    "indicatorCveLinks" | "vulnerabilities" | "evidence" | "currentUserId" | "indicators"
  >,
  indicator: Indicator
): Pick<StoreState, "indicatorCveLinks" | "vulnerabilities" | "evidence"> {
  const result = syncInferredCveLinksForIndicator(
    state.indicatorCveLinks ?? [],
    state.vulnerabilities,
    state.evidence,
    state.indicators,
    indicator,
    { trackedBy: state.currentUserId }
  );
  return {
    indicatorCveLinks: result.indicatorCveLinks,
    vulnerabilities: result.vulnerabilities,
    evidence: result.evidence,
  };
}

function mergeWorkspaces(existing: Workspace[], ids: string[]): Workspace[] {
  const byId = new Map(existing.map((w) => [w.id, w]));
  for (const id of ids) {
    if (!id || byId.has(id)) continue;
    byId.set(id, inferWorkspaceFromId(id));
  }
  return [...byId.values()];
}

function minIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() <= new Date(b).getTime() ? a : b;
}

function maxIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

const initialTenant = createEmptyTenantData();

// Indicator values aren't shown verbatim in the event log — analysts get a
// short hint for context, the full value lives on the indicator record.
function redactValue(value: string): string {
  if (value.length <= 24) return value;
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

function withSourceDocumentMembership(
  documents: SourceDocument[],
  tenantId: string,
  documentId: string | undefined,
  indicatorId: string
): SourceDocument[] {
  if (!documentId) return documents;
  const next = documents.map((doc) => {
    if (doc.id !== documentId) return doc;
    if (doc.indicatorIds.includes(indicatorId)) return doc;
    return { ...doc, indicatorIds: [...doc.indicatorIds, indicatorId] };
  });
  saveSourceDocuments(tenantId, next);
  return next;
}

interface StoreState {
  // Identity / context
  currentUserId: string;
  currentTenantId: string;
  setCurrentUser: (id: string) => void;
  signOutDemo: () => void;
  setCurrentRole: (role: Role) => void;

  // Tenant identity (for the per-tenant isolation banner)
  tenantName: string;
  tenantSubscriptionId: string;
  tenantRegion: string;
  tenantFeatures: TenantFeatures;
  workspaces: Workspace[];
  workspaceObservations: WorkspaceObservation[];
  tenantAssets: TenantAsset[];

  // Data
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

  // Integrations + plumbing
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  servicePrincipals: ServicePrincipal[];
  personalApiKeys: PersonalApiKey[];
  webhooks: WebhookSubscription[];
  savedSearches: SavedSearch[];
  clusterDefinitions: ClusterDefinition[];
  watchlists: Watchlist[];
  indicatorReports: import("./indicator-report").IndicatorReportRecord[];
  sourceDocuments: SourceDocument[];
  /** True when /intelligence auto-loaded sample intel on an empty tenant. */
  intelligencePreviewActive: boolean;
  /** True when /workbench auto-loaded sample investigation data on an empty tenant. */
  workbenchPreviewActive: boolean;
  auditDestination: AuditDestination;
  idpConfig: IdpConfig;

  /** Platform-wide CVE reference corpora sync metadata (ops/cron, not tenant connectors). */
  platformFeedSync: PlatformFeedSyncSummary | null;

  // Mutations
  addIndicator: (i: Indicator, e: Evidence[]) => string;
  addSourceDocument: (doc: SourceDocument) => string;
  /** Link platform CVE corpora to an indicator (materializes tenant row + evidence). */
  linkCveToIndicator: (
    indicatorId: string,
    cveId: string,
    input?: {
      relationshipType?: IndicatorCveRelationshipType;
      source?: IndicatorCveLinkSource;
      confidence?: number;
      context?: string;
      caseId?: string;
      campaignId?: string;
      reportRef?: string;
      description?: string;
      tags?: string[];
    }
  ) => string;
  /** Materialize NVD / KEV / EPSS evidence for a tracked vulnerability. */
  materializeVulnerabilityEvidence: (vulnerabilityId: string) => number;
  /** Ops cron — refresh platform CVE corpora and re-materialize tenant vulnerability evidence. */
  syncPlatformFeeds: () => Promise<PlatformFeedSyncSummary>;
  applyIndicatorEnrichment: (
    indicatorId: string,
    enrichment: import("./enrichment/types").EnrichmentResult,
    opts?: { manual?: boolean; lastManualEnrichmentAt?: string }
  ) => { evidenceCreated: number };
  promoteIndicator: (id: string) => void;
  deprecateIndicator: (id: string) => void;
  recordDisposition: (input: {
    indicatorId: string;
    controlKind: ControlKind;
    outcome: DispositionOutcome;
    bypassCause?: BypassCause;
    notes?: string;
    verdictScoreAtTime: number;
  }) => void;
  updateIndicator: (
    id: string,
    patch: Pick<Partial<Indicator>, "description" | "tags">
  ) => void;
  /** Dual-control reviewer attestation on a material judgment. */
  attestReviewerSignOff: (indicatorId: string, note?: string) => void;
  appendAudit: (a: Omit<AuditEntry, "id" | "at">) => void;
  addIndicatorReport: (input: {
    indicatorId: string;
    generatedBy: string;
    generatedByName?: string;
    payload: import("./indicator-report").IndicatorReport;
  }) => import("./indicator-report").IndicatorReportRecord;
  appendEvent: (e: Omit<PlatformEvent, "id" | "at"> & { at?: string }) => void;

  // User-editable profile fields (full name, position title) — role is NOT
  // user-editable; admins grant submit permission via /profile/team/members.
  updateUserProfile: (id: string, patch: Pick<Partial<User>, "fullName" | "positionTitle">) => void;
  /** Grant or revoke per-user read, edit, or submit permissions (non-admin only). */
  setUserPermissions: (
    userId: string,
    patch: Partial<Pick<User, "canRead" | "canEdit" | "canSubmitIndicators">>
  ) => void;

  // Case mutations (§9 — open / suspend / resolve / notes / timeline)
  addCase: (c: Case) => void;
  updateCase: (id: string, patch: Partial<Case>) => void;

  // Intelligence-requirement mutations
  addIntelligenceRequirement: (
    input: IntelligenceRequirementInput
  ) => IntelligenceRequirement;
  updateIntelligenceRequirement: (
    irId: string,
    patch: Partial<
      Pick<IntelligenceRequirement, "pir" | "description" | "priority" | "owner" | "active">
    >,
    justification?: string
  ) => void;
  updateIRMatchRule: (
    irId: string,
    rule: import("./types").IRMatchRule | undefined,
    justification?: string
  ) => void;
  updateThreatGroup: (
    groupId: string,
    patch: Partial<
      Pick<ThreatGroup, "canonicalName" | "aliases" | "motivation" | "origin" | "active">
    >,
    justification?: string
  ) => void;

  // Integration mutations
  pauseIntegration: (id: string) => void;
  resumeIntegration: (id: string) => void;
  addIntegration: (input: {
    kind: IntegrationKind;
    displayName?: string;
    authConfigured?: boolean;
  }) => Integration;
  loadDemoDataset: () => Promise<void>;
  resetToEmptyTenant: () => void;
  setConsortiumHubEnabled: (enabled: boolean) => void;
  seedConsortiumDemo: () => void;
  /** Sample threat groups, indicators, evidence, IRs, and cluster rules for /intelligence. */
  seedIntelligencePreview: () => void;
  /** Sample indicators, cases, watchlists, and activity for /workbench. */
  seedWorkbenchPreview: () => void;
  assignIntegrationWorkspace: (integrationId: string, workspaceId: string | undefined) => void;
  /** Persist the result of a connector pull. Upserts indicators + evidence
   *  (idempotent on the vendor's `externalId`), emits an
   *  IntegrationSyncEvent, and bumps the integration's lastPullAt + counters.
   *  Returns counts so the caller (UI) can render a summary. */
  ingestNormalizedClaims: (input: {
    integrationId: string;
    sourceId: string;
    claims: import("./connectors/types").NormalizedClaim[];
    outcome: "success" | "partial" | "failure";
    durationMs: number;
    quotaUsedPct?: number;
    errorMessage?: string;
    recordCount?: number;
  }) => {
    indicatorsCreated: number;
    indicatorsUpdated: number;
    evidenceCreated: number;
  };
  ingestWorkspaceObservations: (input: {
    integrationId: string;
    observations: import("./connectors/types").NormalizedWorkspaceObservation[];
    outcome: "success" | "partial" | "failure";
    durationMs: number;
    errorMessage?: string;
  }) => {
    observationsCreated: number;
    observationsUpdated: number;
    telemetryEvidenceCreated: number;
    telemetryEvidenceUpdated: number;
    indicatorsScoringUpdated: number;
    indicatorsAutoCreated: number;
  };
  ingestTenantAssets: (input: {
    integrationId: string;
    assets: import("./connectors/types").NormalizedTenantAsset[];
    externalSource: string;
    outcome: "success" | "partial" | "failure";
    durationMs: number;
    errorMessage?: string;
  }) => {
    assetsCreated: number;
    assetsUpdated: number;
  };
  addServicePrincipal: (sp: ServicePrincipal, secret?: string) => void;
  revokeServicePrincipal: (id: string) => void;
  addPersonalApiKey: (input: {
    name: string;
    key?: PersonalApiKey;
  }) => { key: PersonalApiKey; secret: string };
  revokePersonalApiKey: (id: string) => void;
  addWebhook: (w: WebhookSubscription, signingSecret?: string) => void;
  removeWebhook: (id: string) => void;
  addSavedSearch: (s: SavedSearch) => void;
  removeSavedSearch: (id: string) => void;
  addClusterDefinition: (def: ClusterDefinition) => void;
  removeClusterDefinition: (id: string) => void;
  addWatchlist: (w: Watchlist) => void;
  removeWatchlist: (id: string) => void;
  acknowledgeWatchlist: (id: string) => void;

  /** Acknowledged intelligence-alert ids (tenant-shared; suppresses the alert). */
  acknowledgedAlertIds: string[];
  acknowledgeIntelligenceAlert: (id: string) => void;

  /** Replace core entities from Postgres hydration (persistence mode). */
  hydratePersistenceCore: (payload: TenantHydrationPayload) => void;

  // Helpers
  currentUser: () => User;
  evidenceFor: (indicatorId: string) => Evidence[];
  sourcesById: () => Record<string, Source>;
}

export const useStore = create<StoreState>((set, get) => ({
  currentUserId: DEFAULT_DEMO_USER_ID,
  currentTenantId: TENANT_ACME.id,
  setCurrentUser: (id) =>
    set((s) => {
      const user = s.users.find((u) => u.id === id);
      return {
        currentUserId: id,
        currentTenantId: user?.tenantId ?? s.currentTenantId ?? TENANT_ACME.id,
      };
    }),
  signOutDemo: () =>
    set({ currentUserId: DEFAULT_DEMO_USER_ID, currentTenantId: TENANT_ACME.id }),
  setCurrentRole: (role) =>
    set((s) => ({
      users: s.users.map((u) => (u.id === s.currentUserId ? { ...u, role } : u)),
    })),

  tenantName: "Acme Financial — Production",
  tenantSubscriptionId: "sub-acme-fin-prod-7f8e",
  tenantRegion: "East US 2",
  tenantFeatures: initialTenant.tenantFeatures,
  workspaces: initialTenant.workspaces,
  workspaceObservations: initialTenant.workspaceObservations,
  tenantAssets: initialTenant.tenantAssets,

  users: initialTenant.users,
  indicators: initialTenant.indicators,
  evidence: initialTenant.evidence,
  vulnerabilities: initialTenant.vulnerabilities,
  indicatorCveLinks: initialTenant.indicatorCveLinks ?? [],
  sources: initialTenant.sources,
  threatGroups: initialTenant.threatGroups,
  campaigns: initialTenant.campaigns,
  intelligenceRequirements: initialTenant.intelligenceRequirements,
  cases: initialTenant.cases,
  dispositions: initialTenant.dispositions,
  audit: initialTenant.audit,
  events: initialTenant.events,

  integrations: initialTenant.integrations,
  integrationSyncEvents: initialTenant.integrationSyncEvents,
  servicePrincipals: initialTenant.servicePrincipals,
  personalApiKeys: initialTenant.personalApiKeys,
  webhooks: initialTenant.webhooks,
  savedSearches: initialTenant.savedSearches,
  clusterDefinitions: initialTenant.clusterDefinitions,
  watchlists: initialTenant.watchlists,
  acknowledgedAlertIds: [],
  indicatorReports:
    typeof window !== "undefined" ? loadIndicatorReports(TENANT_ACME.id) : [],
  sourceDocuments: loadSourceDocuments(TENANT_ACME.id),
  intelligencePreviewActive: false,
  workbenchPreviewActive: false,
  auditDestination: initialTenant.auditDestination,
  idpConfig: initialTenant.idpConfig,
  platformFeedSync: null,

  pauseIntegration: (id) => {
    let syncPayload: { integration: Integration; platformEvents: PlatformEvent[] } | undefined;
    set((s) => {
      const integration = s.integrations.find((i) => i.id === id);
      if (!integration) return s;
      const updatedAt = new Date().toISOString();
      const updated: Integration = { ...integration, status: "paused", updatedAt };
      const events = appendEvent(s.events, {
        kind: "integration.paused",
        actorId: s.currentUserId,
        scope: { kind: "integration", id },
        payload: { integrationId: id },
      });
      syncPayload = { integration: updated, platformEvents: [events[0]] };
      return {
        integrations: s.integrations.map((i) => (i.id === id ? updated : i)),
        events,
      };
    });
    if (syncPayload) {
      void syncReplaceIntegration({
        actorId: get().currentUserId,
        integration: syncPayload.integration,
        platformEvents: syncPayload.platformEvents,
      });
    }
  },
  resumeIntegration: (id) => {
    let syncPayload: { integration: Integration; platformEvents: PlatformEvent[] } | undefined;
    set((s) => {
      const integration = s.integrations.find((i) => i.id === id);
      if (!integration) return s;
      const updatedAt = new Date().toISOString();
      const updated: Integration = { ...integration, status: "healthy", updatedAt };
      const events = appendEvent(s.events, {
        kind: "integration.resumed",
        actorId: s.currentUserId,
        scope: { kind: "integration", id },
        payload: { integrationId: id },
      });
      syncPayload = { integration: updated, platformEvents: [events[0]] };
      return {
        integrations: s.integrations.map((i) => (i.id === id ? updated : i)),
        events,
      };
    });
    if (syncPayload) {
      void syncReplaceIntegration({
        actorId: get().currentUserId,
        integration: syncPayload.integration,
        platformEvents: syncPayload.platformEvents,
      });
    }
  },

  addIntegration: (input) => {
    const entry = getCatalogEntry(input.kind);
    if (!entry) {
      throw new Error(`Unknown integration kind: ${input.kind}`);
    }
    const integration = createIntegrationFromCatalog(entry, get().currentUserId, {
      displayName: input.displayName,
      authConfigured: input.authConfigured,
    });
    set((s) => ({
      integrations: [integration, ...s.integrations],
    }));
    void syncCreateIntegration({ actorId: get().currentUserId, integration });
    return integration;
  },

  loadDemoDataset: async () => {
    const [{ createDemoTenantData }, { globexSeedUsers }] = await Promise.all([
      import("./tenant-demo"),
      import("./seed-globex"),
    ]);
    const demo = createDemoTenantData();
    const extraDemoUsers = globexSeedUsers.filter(
      (g) => !demo.users.some((u) => u.id === g.id)
    );
    set({
      ...demo,
      users: [...demo.users, ...extraDemoUsers],
      intelligencePreviewActive: false,
      workbenchPreviewActive: false,
    });
  },

  resetToEmptyTenant: () => {
    set({
      ...createEmptyTenantData(),
      intelligencePreviewActive: false,
      workbenchPreviewActive: false,
    });
  },

  setConsortiumHubEnabled: (enabled) =>
    set((s) => ({
      tenantFeatures: { ...s.tenantFeatures, consortiumHub: enabled },
      ...(enabled ? {} : { workspaces: [], workspaceObservations: [] }),
    })),

  seedConsortiumDemo: () =>
    set((s) => ({
      tenantFeatures: { ...s.tenantFeatures, consortiumHub: true },
      workspaces: HUB_DEMO_WORKSPACES,
      workspaceObservations: buildHubDemoObservations(s.indicators),
    })),

  seedIntelligencePreview: () => {
    const s = get();
    if (!isIntelligenceSurfaceEmpty(s)) return;
    set({ ...INTELLIGENCE_PREVIEW, intelligencePreviewActive: true });
  },

  seedWorkbenchPreview: () => {
    const s = get();
    const patch = workbenchPreviewPatch(s);
    if (!patch) return;
    set({
      ...patch,
      workbenchPreviewActive: true,
      ...(seedsIntelligenceFromWorkbench(patch) ? { intelligencePreviewActive: true } : {}),
    });
  },

  assignIntegrationWorkspace: (integrationId, workspaceId) => {
    let syncPayload: Integration | undefined;
    set((s) => {
      const integration = s.integrations.find((i) => i.id === integrationId);
      if (!integration) return s;
      const updatedAt = new Date().toISOString();
      const updated: Integration = { ...integration, workspaceId, updatedAt };
      syncPayload = updated;
      return {
        integrations: s.integrations.map((i) => (i.id === integrationId ? updated : i)),
        workspaces: workspaceId ? mergeWorkspaces(s.workspaces, [workspaceId]) : s.workspaces,
      };
    });
    if (syncPayload) {
      void syncReplaceIntegration({
        actorId: get().currentUserId,
        integration: syncPayload,
      });
    }
  },

  ingestNormalizedClaims: (input) => {
    const s = get();
    const integration = s.integrations.find((i) => i.id === input.integrationId);
    if (!integration) {
      return { indicatorsCreated: 0, indicatorsUpdated: 0, evidenceCreated: 0 };
    }

    const applied = applyNormalizedClaims(
      {
        indicators: s.indicators,
        evidence: s.evidence,
        integration,
        sources: Object.fromEntries(s.sources.map((src) => [src.id, src])),
      },
      { ...input, actorId: s.currentUserId }
    );

    set((state) => {
      const indicators = [...state.indicators];
      for (const indicator of applied.indicatorsToCreate) {
        indicators.push(indicator);
      }
      for (const indicator of applied.indicatorsToUpdate) {
        const idx = indicators.findIndex((i) => i.id === indicator.id);
        if (idx >= 0) indicators[idx] = indicator;
      }

      let cveState = {
        indicatorCveLinks: state.indicatorCveLinks ?? [],
        vulnerabilities: state.vulnerabilities,
        evidence: [...state.evidence, ...applied.evidenceToCreate],
        indicators,
      };
      for (const indicator of [...applied.indicatorsToCreate, ...applied.indicatorsToUpdate]) {
        cveState = {
          ...cveState,
          ...applyConnectorCveLinksForIndicator(cveState, indicator, input.claims),
        };
      }

      return {
        indicators: cveState.indicators,
        evidence: cveState.evidence,
        indicatorCveLinks: cveState.indicatorCveLinks,
        vulnerabilities: cveState.vulnerabilities,
        integrationSyncEvents: [applied.syncEvent, ...state.integrationSyncEvents],
        integrations: state.integrations.map((i) =>
          i.id === input.integrationId ? applied.integration : i
        ),
        audit: [applied.auditEntry, ...state.audit],
      };
    });

    void syncIngestNormalizedClaims({
      actorId: s.currentUserId,
      ...input,
    });

    return {
      indicatorsCreated: applied.indicatorsCreated,
      indicatorsUpdated: applied.indicatorsUpdated,
      evidenceCreated: applied.evidenceCreated,
    };
  },

  ingestWorkspaceObservations: (input) => {
    const observations = input.observations.map(canonicalizeWorkspaceObservation);
    let observationsCreated = 0;
    let observationsUpdated = 0;
    let telemetryEvidenceCreated = 0;
    let telemetryEvidenceUpdated = 0;
    let indicatorsScoringUpdated = 0;
    let indicatorsAutoCreated = 0;

    set((s) => {
      const integration = s.integrations.find((i) => i.id === input.integrationId);
      const mappedSourceId = integration ? sourceIdForKind(integration.kind) : undefined;
      const next = [...s.workspaceObservations];
      const byKey = new Map<string, WorkspaceObservation>(
        next.map((o) => [
          workspaceObservationLookupKey(
            o.workspaceId,
            o.integrationId,
            o.indicatorType,
            o.indicatorValue
          ),
          o,
        ])
      );
      const byExternalId = new Map<string, WorkspaceObservation>(
        next.map((o) => [o.id, o])
      );
      const nextDispositions = [...s.dispositions];

      for (const obs of observations) {
        const extId = `wobs_ext_${obs.externalId.replace(/[^a-z0-9]+/gi, "_")}`;
        const integrationId = input.integrationId;
        const mappedBypass = mapNativeBypassCause(
          obs.nativeBypassCause,
          integration?.bypassCauseMapping
        );
        const key = workspaceObservationLookupKey(
          obs.workspaceId,
          integrationId,
          obs.indicatorType,
          obs.indicatorValue
        );
        const existing = byKey.get(key) ?? byExternalId.get(extId);

        if (existing) {
          const idx = next.findIndex((o) => o.id === existing.id);
          if (idx >= 0) {
            next[idx] = {
              ...existing,
              integrationId,
              sourceId: mappedSourceId ?? existing.sourceId,
              indicatorValue: obs.indicatorValue,
              observed: obs.observed,
              encounterCount: obs.encounterCount,
              firstObservedAt: minIso(
                existing.firstObservedAt,
                obs.firstObservedAt ?? obs.lastObservedAt
              ),
              lastObservedAt: maxIso(existing.lastObservedAt, obs.lastObservedAt),
              dispositionOutcome: obs.dispositionOutcome ?? existing.dispositionOutcome,
              bypassCause: mappedBypass ?? existing.bypassCause,
            };
            byKey.set(key, next[idx]);
            observationsUpdated += 1;
          }
        } else {
          const row: WorkspaceObservation = {
            id: extId,
            workspaceId: obs.workspaceId,
            integrationId,
            sourceId: mappedSourceId,
            indicatorType: obs.indicatorType,
            indicatorValue: obs.indicatorValue,
            observed: obs.observed,
            encounterCount: obs.encounterCount,
            firstObservedAt: obs.firstObservedAt ?? obs.lastObservedAt,
            lastObservedAt: obs.lastObservedAt,
            dispositionOutcome: obs.dispositionOutcome,
            bypassCause: mappedBypass,
          };
          next.push(row);
          byKey.set(key, row);
          byExternalId.set(extId, row);
          observationsCreated += 1;
        }
      }

      const workspaceIds = [
        ...new Set(observations.map((o) => o.workspaceId)),
      ];

      let nextEvidence = s.evidence;

      // Auto-create provisional indicators for BYPASSED known-bads the tenant
      // doesn't yet track — a control gap on an untracked IOC should still
      // surface. Gated to observations that affect this tenant's own scoring
      // (not partner-only consortium rollups). Scoring then attaches telemetry
      // evidence + the internalBypassed signal to the new indicator.
      const provisional: Indicator[] = [];
      if (integration) {
        const tenantWorkspaceIds = localTenantWorkspaceIds(s.users);
        const seenKeys = new Set(s.indicators.map((i) => indicatorLookupKey(i.type, i.value)));
        for (const obs of observations) {
          if (obs.dispositionOutcome !== "bypassed" || !obs.observed) continue;
          if (
            !workspaceObservationAffectsTenantScoring(obs, {
              tenantWorkspaceIds,
              consortiumHubEnabled: s.tenantFeatures.consortiumHub,
              integrationWorkspaceId: integration.workspaceId,
            })
          ) {
            continue;
          }
          const value = normalizeIndicatorValue(obs.indicatorType, obs.indicatorValue);
          const key = indicatorLookupKey(obs.indicatorType, value);
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          provisional.push(makeProvisionalIndicatorFromObservation(obs, s.currentUserId));
        }
      }
      indicatorsAutoCreated = provisional.length;

      const baseIndicators = provisional.length
        ? [...s.indicators, ...provisional]
        : s.indicators;
      let nextIndicators = baseIndicators;

      // Closed-loop: materialize Disposition rows for bypasses. Mapped causes
      // populate taxonomy buckets; unmapped native codes leave bypassCause
      // unset so the chart can show an honest "uncategorized" gap.
      for (const obs of observations) {
        if (obs.dispositionOutcome !== "bypassed") continue;
        const mappedBypass = mapNativeBypassCause(
          obs.nativeBypassCause,
          integration?.bypassCauseMapping
        );
        const indicatorValue = normalizeIndicatorValue(obs.indicatorType, obs.indicatorValue);
        const indicator = baseIndicators.find(
          (i) =>
            indicatorLookupKey(i.type, i.value) ===
            indicatorLookupKey(obs.indicatorType, indicatorValue)
        );
        if (!indicator) continue;
        const extId = `wobs_ext_${obs.externalId.replace(/[^a-z0-9]+/gi, "_")}`;
        const dispId = `disp_auto_${extId}`;
        const existingDispIdx = nextDispositions.findIndex((d) => d.id === dispId);
        if (existingDispIdx >= 0) {
          const existingDisp = nextDispositions[existingDispIdx];
          nextDispositions[existingDispIdx] = {
            ...existingDisp,
            indicatorId: indicator.id,
            bypassCause: mappedBypass,
            encounterCount: Math.max(existingDisp.encounterCount, obs.encounterCount),
            lastEncounterAt: maxIso(existingDisp.lastEncounterAt, obs.lastObservedAt),
          };
          continue;
        }
        nextDispositions.push({
          id: dispId,
          indicatorId: indicator.id,
          controlId: `ctrl_${input.integrationId}`,
          controlKind: "edr",
          deployedAt: obs.firstObservedAt ?? obs.lastObservedAt ?? new Date().toISOString(),
          outcome: "bypassed",
          bypassCause: mappedBypass,
          analystConfirmed: false,
          encounterCount: obs.encounterCount,
          blockCount: 0,
          lastEncounterAt: obs.lastObservedAt,
          notes: obs.nativeBypassCause
            ? `Connector bypass: ${obs.nativeBypassCause}`
            : undefined,
        });
      }

      if (integration) {
        const scoring = applyWorkspaceObservationScoring({
          integration,
          actorId: s.currentUserId,
          observations,
          indicators: baseIndicators,
          evidence: s.evidence,
          tenantWorkspaceIds: localTenantWorkspaceIds(s.users),
          consortiumHubEnabled: s.tenantFeatures.consortiumHub,
        });
        telemetryEvidenceCreated = scoring.telemetryEvidenceCreated;
        telemetryEvidenceUpdated = scoring.telemetryEvidenceUpdated;
        indicatorsScoringUpdated = scoring.indicatorsToUpdate.length;

        if (
          scoring.evidenceToCreate.length > 0 ||
          scoring.indicatorsToUpdate.length > 0
        ) {
          nextEvidence = [...s.evidence, ...scoring.evidenceToCreate];
          const indicatorPatch = new Map(
            scoring.indicatorsToUpdate.map((i) => [i.id, i] as const)
          );
          nextIndicators = baseIndicators.map((i) => indicatorPatch.get(i.id) ?? i);
        }
      }

      return {
        workspaceObservations: next,
        workspaces: mergeWorkspaces(s.workspaces, workspaceIds),
        evidence: nextEvidence,
        indicators: nextIndicators,
        dispositions: nextDispositions,
      };
    });

    return {
      observationsCreated,
      observationsUpdated,
      telemetryEvidenceCreated,
      telemetryEvidenceUpdated,
      indicatorsScoringUpdated,
      indicatorsAutoCreated,
    };
  },

  ingestTenantAssets: (input) => {
    let assetsCreated = 0;
    let assetsUpdated = 0;

    set((s) => {
      const integration = s.integrations.find((i) => i.id === input.integrationId);
      const merged = applyTenantAssets({
        existing: s.tenantAssets,
        incoming: input.assets,
        externalSource: input.externalSource,
      });
      assetsCreated = merged.created;
      assetsUpdated = merged.updated;

      return {
        tenantAssets: merged.assets,
        integrations: integration
          ? s.integrations.map((i) =>
              i.id === input.integrationId
                ? {
                    ...i,
                    lastPullAt: new Date().toISOString(),
                    pullCount24h: i.pullCount24h + 1,
                    status: input.outcome === "failure" ? i.status : "healthy",
                  }
                : i
            )
          : s.integrations,
      };
    });

    return { assetsCreated, assetsUpdated };
  },

  addServicePrincipal: (sp, secret) => {
    const s = get();
    set({
      servicePrincipals: [sp, ...s.servicePrincipals],
      events: appendEvent(s.events, {
        kind: "service_principal.added",
        actorId: s.currentUserId,
        scope: { kind: "service_principal", id: sp.id },
        payload: { servicePrincipalId: sp.id },
      }),
    });
    void syncCreateServicePrincipal({
      actorId: s.currentUserId,
      principal: sp,
      secret,
    });
  },
  revokeServicePrincipal: (id) => {
    const s = get();
    set({
      servicePrincipals: s.servicePrincipals.map((sp) =>
        sp.id === id ? { ...sp, status: "revoked" as const } : sp
      ),
      events: appendEvent(s.events, {
        kind: "service_principal.revoked",
        actorId: s.currentUserId,
        scope: { kind: "service_principal", id },
        payload: { servicePrincipalId: id },
      }),
    });
    void syncRevokeServicePrincipal({ actorId: s.currentUserId, principalId: id });
  },

  addPersonalApiKey: (input) => {
    if (input.key) {
      set((s) => ({
        personalApiKeys: [input.key!, ...s.personalApiKeys],
      }));
      return { key: input.key, secret: "" };
    }
    const id = `pak_${Math.random().toString(36).slice(2, 10)}`;
    const suffix = Math.random().toString(36).slice(2, 6);
    const secret = `pk_live_${Math.random().toString(36).slice(2, 18)}${suffix}`;
    const key: PersonalApiKey = {
      id,
      userId: get().currentUserId,
      name: input.name.trim(),
      prefix: `pk_live_…${suffix}`,
      status: "active",
      createdAt: new Date().toISOString(),
    };
    set((s) => ({
      personalApiKeys: [key, ...s.personalApiKeys],
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "user.profile_update",
          resourceKind: "personal_api_key",
          resourceId: id,
          justification: `Created API key ${key.name}`,
        },
        ...s.audit,
      ],
    }));
    return { key, secret };
  },

  revokePersonalApiKey: (id) =>
    set((s) => ({
      personalApiKeys: s.personalApiKeys.map((k) =>
        k.id === id ? { ...k, status: "revoked" as const } : k
      ),
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "user.profile_update",
          resourceKind: "personal_api_key",
          resourceId: id,
          justification: "Revoked personal API key",
        },
        ...s.audit,
      ],
    })),

  addWebhook: (w, signingSecret) => {
    const s = get();
    const secret =
      signingSecret ?? `whsec_${Math.random().toString(36).slice(2, 18)}`;
    set({
      webhooks: [w, ...s.webhooks],
      events: appendEvent(s.events, {
        kind: "webhook.added",
        actorId: s.currentUserId,
        scope: { kind: "webhook", id: w.id },
        payload: { webhookId: w.id },
      }),
    });
    void syncCreateWebhook({
      actorId: s.currentUserId,
      webhook: w,
      signingSecret: secret,
    });
  },
  removeWebhook: (id) => {
    const s = get();
    set({
      webhooks: s.webhooks.filter((w) => w.id !== id),
      events: appendEvent(s.events, {
        kind: "webhook.removed",
        actorId: s.currentUserId,
        scope: { kind: "webhook", id },
        payload: { webhookId: id },
      }),
    });
    void syncRemoveWebhook({ actorId: s.currentUserId, webhookId: id });
  },

  addSavedSearch: (search) => {
    set((s) => ({
      savedSearches: [search, ...s.savedSearches],
    }));
    void syncCreateSavedSearch({ actorId: get().currentUserId, search });
  },
  removeSavedSearch: (id) => {
    set((s) => ({
      savedSearches: s.savedSearches.filter((x) => x.id !== id),
    }));
    void syncRemoveSavedSearch({ actorId: get().currentUserId, searchId: id });
  },
  addClusterDefinition: (def) =>
    set((s) => ({
      clusterDefinitions: [def, ...s.clusterDefinitions],
    })),
  removeClusterDefinition: (id) =>
    set((s) => ({
      clusterDefinitions: s.clusterDefinitions.filter((d) => d.id !== id),
    })),
  addWatchlist: (watchlist) => {
    set((s) => ({
      watchlists: [watchlist, ...s.watchlists],
    }));
    void syncCreateWatchlist({ actorId: get().currentUserId, watchlist });
  },
  removeWatchlist: (id) => {
    set((s) => ({
      watchlists: s.watchlists.filter((w) => w.id !== id),
    }));
    void syncRemoveWatchlist({ actorId: get().currentUserId, watchlistId: id });
  },
  acknowledgeWatchlist: (id) => {
    const now = new Date().toISOString();
    set((s) => ({
      watchlists: s.watchlists.map((watchlist) =>
        watchlist.id === id ? { ...watchlist, lastAcknowledgedAt: now } : watchlist
      ),
    }));
  },

  acknowledgeIntelligenceAlert: (id) => {
    set((s) =>
      s.acknowledgedAlertIds.includes(id)
        ? s
        : { acknowledgedAlertIds: [...s.acknowledgedAlertIds, id] }
    );
  },

  updateUserProfile: (id, patch) => {
    const s = get();
    set({
      users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    });
    void syncUpdateUserProfile({ actorId: s.currentUserId, userId: id, patch });
  },

  setUserPermissions: (userId, patch) => {
    const s = get();
    const target = s.users.find((u) => u.id === userId);
    if (!target || target.role === "admin") return;

    const next = { ...target, ...patch };
    if (patch.canRead === false) {
      next.canEdit = false;
      next.canSubmitIndicators = false;
    }
    if (patch.canEdit === false) {
      next.canSubmitIndicators = false;
    }

    const labels: string[] = [];
    if (patch.canRead !== undefined) {
      labels.push(patch.canRead ? "read granted" : "read revoked");
    }
    if (patch.canEdit !== undefined) {
      labels.push(patch.canEdit ? "edit granted" : "edit revoked");
    }
    if (patch.canSubmitIndicators !== undefined) {
      labels.push(patch.canSubmitIndicators ? "submit granted" : "submit revoked");
    }

    set({
      users: s.users.map((u) => (u.id === userId ? next : u)),
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "user.profile_update",
          resourceKind: "user",
          resourceId: userId,
          justification: `Updated permissions for ${target.fullName}: ${labels.join(", ")}`,
        },
        ...s.audit,
      ],
    });
    void syncUpdateUserPermissions({
      actorId: s.currentUserId,
      userId,
      patch,
    });
  },

  addCase: (c) => {
    const s = get();
    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "case.create",
      resourceKind: "case",
      resourceId: c.id,
    };
    const events = appendEvent(s.events, {
      kind: "case.created",
      actorId: s.currentUserId,
      scope: { kind: "case", id: c.id },
      payload: {
        caseId: c.id,
        indicatorIds: c.indicatorIds,
        severity: c.severity,
      },
    });

    set({
      cases: [c, ...s.cases],
      audit: [auditEntry, ...s.audit],
      events,
    });

    void syncCreateCase({
      actorId: s.currentUserId,
      case: c,
      auditEntry,
      platformEvent: events[0],
    });
  },
  updateCase: (id, patch) => {
    let syncPayload:
      | { case: Case; auditEntry: AuditEntry; platformEvents: PlatformEvent[] }
      | undefined;

    set((s) => {
      const previous = s.cases.find((c) => c.id === id);
      if (!previous) return s;

      const updatedCase = { ...previous, ...patch };
      const updatedCases = s.cases.map((c) => (c.id === id ? updatedCase : c));

      let indicatorCveLinks = s.indicatorCveLinks ?? [];
      let vulnerabilities = s.vulnerabilities;
      let evidence = s.evidence;
      if (patch.indicatorIds) {
        const added = patch.indicatorIds.filter((indId) => !previous.indicatorIds.includes(indId));
        const caseCveIds = distinctCveIdsFromLinks(
          indicatorCveLinks.filter((l) => l.caseId === id)
        );
        for (const cveId of caseCveIds) {
          for (const indicatorId of added) {
            const linked = inferSameIncidentCveLink(
              {
                indicatorCveLinks,
                vulnerabilities,
                evidence,
                indicators: s.indicators,
              },
              id,
              indicatorId,
              cveId,
              s.currentUserId
            );
            indicatorCveLinks = linked.indicatorCveLinks;
            vulnerabilities = linked.vulnerabilities;
            evidence = linked.evidence;
          }
        }
      }

      const auditEntry: AuditEntry = {
        id: `a_${Math.random().toString(36).slice(2, 10)}`,
        at: new Date().toISOString(),
        actorId: s.currentUserId,
        actorKind: "user",
        action: patch.status ? "case.state_change" : "case.update",
        resourceKind: "case",
        resourceId: id,
      };
      const platformEvents: PlatformEvent[] = [];
      let events = s.events;

      if (patch.status && previous.status !== patch.status) {
        const stateEvent = appendEvent(events, {
          kind: "case.state_changed",
          actorId: s.currentUserId,
          scope: { kind: "case", id },
          payload: { caseId: id, from: previous.status, to: patch.status },
        });
        events = stateEvent;
        platformEvents.push(stateEvent[0]);
      }
      if (patch.notes && previous) {
        const previousNoteIds = new Set((previous.notes ?? []).map((n) => n.id));
        const newNote = patch.notes.find((n) => !previousNoteIds.has(n.id));
        if (newNote) {
          const noteEvent = appendEvent(events, {
            kind: "case.note_added",
            actorId: newNote.authorId,
            scope: { kind: "case", id },
            payload: { caseId: id, noteId: newNote.id, mentions: newNote.mentions },
          });
          events = noteEvent;
          platformEvents.push(noteEvent[0]);
        }
      }

      syncPayload = { case: updatedCase, auditEntry, platformEvents };
      return {
        cases: updatedCases,
        audit: [auditEntry, ...s.audit],
        events,
        indicatorCveLinks,
        vulnerabilities,
        evidence,
      };
    });

    if (syncPayload) {
      void syncUpdateCase({
        actorId: get().currentUserId,
        case: syncPayload.case,
        auditEntry: syncPayload.auditEntry,
        platformEvents: syncPayload.platformEvents,
      });
    }
  },

  addIndicator: (i, e) => {
    const s = get();
    const canonical = canonicalizeIndicator(i);
    const lookupKey = indicatorLookupKey(canonical.type, canonical.value);
    const existing = s.indicators.find(
      (indicator) => indicatorLookupKey(indicator.type, indicator.value) === lookupKey
    );

    const sources = Object.fromEntries(s.sources.map((src) => [src.id, src]));

    if (existing) {
      const remappedEvidence = e.map((entry) => ({ ...entry, subjectId: existing.id }));
      const mergedEvidence = [...s.evidence, ...remappedEvidence];
      const updatedIndicator = reconcileIndicatorTenantSignals(
        {
          ...existing,
          value: canonical.value,
          sourceDocumentId: canonical.sourceDocumentId ?? existing.sourceDocumentId,
        },
        mergedEvidence.filter((entry) => entry.subjectId === existing.id),
        sources
      );
      const cveLinkage = applyIndicatorCveLinkage(
        { ...s, evidence: mergedEvidence },
        updatedIndicator
      );
      const auditEntry: AuditEntry = {
        id: `a_${Math.random().toString(36).slice(2, 10)}`,
        at: new Date().toISOString(),
        actorId: s.currentUserId,
        actorKind: "user",
        action: "indicator.submit",
        resourceKind: "indicator",
        resourceId: existing.id,
      };

      const platformEvent = appendEvent(s.events, {
        kind: "indicator.submitted",
        actorId: s.currentUserId,
        scope: { kind: "indicator", id: existing.id },
        payload: {
          indicatorId: existing.id,
          indicatorType: updatedIndicator.type,
          valueRedacted: redactValue(updatedIndicator.value),
          verdictScore: 50,
        },
      })[0]!;

      const sourceDocuments = withSourceDocumentMembership(
        s.sourceDocuments,
        s.currentTenantId,
        updatedIndicator.sourceDocumentId,
        existing.id
      );

      set({
        indicators: s.indicators.map((indicator) =>
          indicator.id === existing.id ? updatedIndicator : indicator
        ),
        evidence: cveLinkage.evidence,
        vulnerabilities: cveLinkage.vulnerabilities,
        indicatorCveLinks: cveLinkage.indicatorCveLinks,
        audit: [auditEntry, ...s.audit],
        events: [platformEvent, ...s.events],
        sourceDocuments,
      });

      void syncSubmitIndicator({
        actorId: s.currentUserId,
        indicator: updatedIndicator,
        evidence: remappedEvidence,
        auditEntry,
        platformEvent,
      });

      return existing.id;
    }

    const mergedEvidence = [...s.evidence, ...e];
    const indicator = reconcileIndicatorTenantSignals(canonical, mergedEvidence, sources);
    const cveLinkage = applyIndicatorCveLinkage(
      { ...s, evidence: mergedEvidence },
      indicator
    );
    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "indicator.submit",
      resourceKind: "indicator",
      resourceId: indicator.id,
    };
    const platformEvent = appendEvent(s.events, {
      kind: "indicator.submitted",
      actorId: s.currentUserId,
      scope: { kind: "indicator", id: indicator.id },
      payload: {
        indicatorId: indicator.id,
        indicatorType: indicator.type,
        valueRedacted: redactValue(indicator.value),
        verdictScore: 50,
      },
    })[0]!;

    set({
      indicators: [indicator, ...s.indicators],
      evidence: cveLinkage.evidence,
      vulnerabilities: cveLinkage.vulnerabilities,
      indicatorCveLinks: cveLinkage.indicatorCveLinks,
      audit: [auditEntry, ...s.audit],
      events: [platformEvent, ...s.events],
      sourceDocuments: withSourceDocumentMembership(
        s.sourceDocuments,
        s.currentTenantId,
        indicator.sourceDocumentId,
        indicator.id
      ),
    });

    void syncSubmitIndicator({
      actorId: s.currentUserId,
      indicator,
      evidence: e,
      auditEntry,
      platformEvent,
    });

    return indicator.id;
  },

  addSourceDocument: (doc) => {
    const s = get();
    const sourceDocuments = [doc, ...s.sourceDocuments.filter((d) => d.id !== doc.id)];
    saveSourceDocuments(s.currentTenantId, sourceDocuments);
    set({ sourceDocuments });
    return doc.id;
  },

  linkCveToIndicator: (indicatorId, cveId, input) => {
    const s = get();
    const indicator = s.indicators.find((i) => i.id === indicatorId);
    if (!indicator) {
      throw new Error("Indicator not found");
    }
    if (!isValidCveId(cveId)) {
      throw new Error("Invalid CVE identifier");
    }
    const result = linkCveToIndicatorInMemory(
      s.indicatorCveLinks ?? [],
      s.vulnerabilities,
      s.evidence,
      s.indicators,
      indicator,
      cveId,
      {
        trackedBy: s.currentUserId,
        relationshipType: input?.relationshipType,
        source: input?.source,
        confidence: input?.confidence,
        context: input?.context,
        caseId: input?.caseId,
        campaignId: input?.campaignId,
        reportRef: input?.reportRef,
        description: input?.description,
        tags: input?.tags,
      }
    );
    if (!result.vulnerabilityId) {
      throw new Error("CVE could not be linked — not in platform catalog");
    }
    const ingestEvent = appendEvent(get().events, {
      kind: "vulnerability.ingested",
      actorId: s.currentUserId,
      scope: { kind: "vulnerability", id: result.vulnerabilityId },
      payload: {
        vulnerabilityId: result.vulnerabilityId,
        cveId: normalizeCveId(cveId),
        connectorLabel: input?.source,
      },
    });
    set({
      indicatorCveLinks: result.indicatorCveLinks,
      vulnerabilities: result.vulnerabilities,
      evidence: result.evidence,
      events: ingestEvent,
    });
    return result.vulnerabilityId;
  },

  materializeVulnerabilityEvidence: (vulnerabilityId) => {
    const s = get();
    const vulnerability = s.vulnerabilities.find((v) => v.id === vulnerabilityId);
    if (!vulnerability) return 0;
    loadPlatformFeedSeed();
    const { evidence: merged, created, updated } = mergeVulnerabilityEvidence(
      s.evidence,
      vulnerabilityId,
      vulnerability.cveId
    );
    if (created === 0 && updated === 0) return 0;
    set({ evidence: merged });
    return created + updated;
  },

  syncPlatformFeeds: async () => {
    const trackedCveIds = get().vulnerabilities.map((v) => v.cveId);
    const summary = await runPlatformFeedSync(trackedCveIds);
    const vulnIds = get().vulnerabilities.map((v) => v.id);
    for (const id of vulnIds) {
      get().materializeVulnerabilityEvidence(id);
    }
    set({ platformFeedSync: summary });
    return summary;
  },

  applyIndicatorEnrichment: (indicatorId, enrichment, opts) => {
    const manual = opts?.manual ?? false;
    let evidenceCreated = 0;
    let syncPayload:
      | {
          auditEntry: AuditEntry;
          platformEvent: PlatformEvent;
        }
      | undefined;

    set((s) => {
      const idx = s.indicators.findIndex((i) => i.id === indicatorId);
      if (idx < 0) return s;

      const indicator = s.indicators[idx];
      const subjectEvidence = s.evidence.filter((e) => e.subjectId === indicatorId);
      const applied = applyEnrichmentToIndicator(indicator, subjectEvidence, enrichment);
      evidenceCreated = applied.evidenceCreated;

      let auditEntry: AuditEntry | undefined;
      let platformEvent: PlatformEvent | undefined;
      if (manual) {
        auditEntry = {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "indicator.enrich",
          resourceKind: "indicator",
          resourceId: indicatorId,
          justification: `Vendor refresh · ${evidenceCreated} new claim${evidenceCreated === 1 ? "" : "s"}`,
        };
        platformEvent = appendEvent(s.events, {
          kind: "indicator.enriched",
          actorId: s.currentUserId,
          scope: { kind: "indicator", id: indicatorId },
          payload: {
            indicatorId,
            sourcesQueried: enrichment.sources.length,
            claimsAttached: evidenceCreated,
            durationMs: enrichment.durationMs,
          },
        })[0];
        syncPayload = { auditEntry, platformEvent };
      }

      const nextIndicators = [...s.indicators];
      nextIndicators[idx] = {
        ...applied.indicator,
        ...(manual
          ? {
              lastManualEnrichmentAt:
                opts?.lastManualEnrichmentAt ?? new Date().toISOString(),
            }
          : {}),
      };

      return {
        indicators: nextIndicators,
        evidence: applied.newEvidence.length
          ? [...s.evidence, ...applied.newEvidence]
          : s.evidence,
        audit: auditEntry ? [auditEntry, ...s.audit] : s.audit,
        events: manual
          ? appendEvent(s.events, {
              kind: "indicator.enriched",
              actorId: s.currentUserId,
              scope: { kind: "indicator", id: indicatorId },
              payload: {
                indicatorId,
                sourcesQueried: enrichment.sources.length,
                claimsAttached: evidenceCreated,
                durationMs: enrichment.durationMs,
              },
            })
          : s.events,
      };
    });

    if (syncPayload) {
      void syncApplyIndicatorEnrichment({
        actorId: get().currentUserId,
        indicatorId,
        enrichment,
        auditEntry: syncPayload.auditEntry,
        platformEvent: syncPayload.platformEvent,
      });
    } else if (!manual) {
      void syncApplyIndicatorEnrichment({
        actorId: get().currentUserId,
        indicatorId,
        enrichment,
      });
    }

    return { evidenceCreated };
  },

  promoteIndicator: (id) => {
    const s = get();
    const previous = s.indicators.find((i) => i.id === id);
    if (!previous) return;

    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "indicator.promote",
      resourceKind: "indicator",
      resourceId: id,
    };
    const platformEvent = appendEvent(s.events, {
      kind: "indicator.promoted",
      actorId: s.currentUserId,
      scope: { kind: "indicator", id },
      payload: {
        indicatorId: id,
        fromState: previous.state,
        toState: "published",
      },
    })[0];

    set({
      indicators: s.indicators.map((i) => (i.id === id ? { ...i, state: "published" } : i)),
      audit: [auditEntry, ...s.audit],
      events: appendEvent(s.events, {
        kind: "indicator.promoted",
        actorId: s.currentUserId,
        scope: { kind: "indicator", id },
        payload: {
          indicatorId: id,
          fromState: previous.state,
          toState: "published",
        },
      }),
    });

    void syncPromoteIndicator({
      actorId: s.currentUserId,
      indicatorId: id,
      auditEntry,
      platformEvent,
    });
  },

  deprecateIndicator: (id) => {
    const s = get();
    const previous = s.indicators.find((i) => i.id === id);
    if (!previous || previous.state === "deprecated") return;

    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "indicator.deprecate",
      resourceKind: "indicator",
      resourceId: id,
    };
    const platformEvent = appendEvent(s.events, {
      kind: "indicator.deprecated",
      actorId: s.currentUserId,
      scope: { kind: "indicator", id },
      payload: {
        indicatorId: id,
        fromState: previous.state,
        toState: "deprecated",
      },
    })[0];

    set({
      indicators: s.indicators.map((i) => (i.id === id ? { ...i, state: "deprecated" } : i)),
      audit: [auditEntry, ...s.audit],
      events: appendEvent(s.events, {
        kind: "indicator.deprecated",
        actorId: s.currentUserId,
        scope: { kind: "indicator", id },
        payload: {
          indicatorId: id,
          fromState: previous.state,
          toState: "deprecated",
        },
      }),
    });

    void syncDeprecateIndicator({
      actorId: s.currentUserId,
      indicatorId: id,
      auditEntry,
      platformEvent,
    });
  },

  recordDisposition: (input) => {
    const s = get();
    const indicator = s.indicators.find((i) => i.id === input.indicatorId);
    if (!indicator) return;

    const disposition: Disposition = {
      id: `disp_${Math.random().toString(36).slice(2, 10)}`,
      indicatorId: input.indicatorId,
      controlId: `ctrl_manual_${Math.random().toString(36).slice(2, 8)}`,
      controlKind: input.controlKind,
      deployedAt: new Date().toISOString(),
      outcome: input.outcome,
      bypassCause: input.bypassCause,
      analystConfirmed: true,
      encounterCount: input.outcome === "no_encounter" ? 0 : 1,
      blockCount: input.outcome === "blocked" ? 1 : 0,
      lastEncounterAt: input.outcome === "no_encounter" ? undefined : new Date().toISOString(),
      notes: input.notes?.trim() || undefined,
    };

    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "disposition.update",
      resourceKind: "indicator",
      resourceId: input.indicatorId,
      justification: `${input.controlKind}:${input.outcome}`,
    };
    const platformEvent = appendEvent(s.events, {
      kind: "disposition.received",
      actorId: s.currentUserId,
      scope: { kind: "indicator", id: input.indicatorId },
      payload: {
        indicatorId: input.indicatorId,
        outcome: input.outcome,
        bypassCause: input.bypassCause,
        verdictScoreAtTime: input.verdictScoreAtTime,
      },
    })[0];

    set({
      dispositions: [disposition, ...s.dispositions],
      audit: [auditEntry, ...s.audit],
      events: appendEvent(s.events, {
        kind: "disposition.received",
        actorId: s.currentUserId,
        scope: { kind: "indicator", id: input.indicatorId },
        payload: {
          indicatorId: input.indicatorId,
          outcome: input.outcome,
          bypassCause: input.bypassCause,
          verdictScoreAtTime: input.verdictScoreAtTime,
        },
      }),
    });

    void syncRecordDisposition({
      actorId: s.currentUserId,
      disposition,
      auditEntry,
      platformEvent,
    });
  },

  updateIndicator: (id, patch) => {
    const s = get();
    const previous = s.indicators.find((i) => i.id === id);
    if (!previous) return;

    const next: Indicator = { ...previous };
    if (patch.description !== undefined) {
      next.description = patch.description.trim() || undefined;
    }
    if (patch.tags !== undefined) {
      next.tags = [
        ...new Set(patch.tags.map(normalizeIndicatorTag).filter((t): t is string => Boolean(t))),
      ];
    }

    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
      actorId: s.currentUserId,
      actorKind: "user",
      action: "indicator.update",
      resourceKind: "indicator",
      resourceId: id,
    };

    const cveLinkage = applyIndicatorCveLinkage(s, next);

    set({
      indicators: s.indicators.map((i) => (i.id === id ? next : i)),
      indicatorCveLinks: cveLinkage.indicatorCveLinks,
      vulnerabilities: cveLinkage.vulnerabilities,
      evidence: cveLinkage.evidence,
      audit: [auditEntry, ...s.audit],
    });

    void syncUpdateIndicator({
      actorId: s.currentUserId,
      indicator: next,
      auditEntry,
    });
  },

  attestReviewerSignOff: (indicatorId, note) => {
    const s = get();
    const previous = s.indicators.find((i) => i.id === indicatorId);
    if (!previous) throw new Error("Indicator not found");
    if (previous.reviewerSignOff) throw new Error("Already attested");
    if (previous.submittedBy === s.currentUserId) {
      throw new Error("Analyst who produced this judgment cannot also attest");
    }
    const attestedAt = new Date().toISOString();
    const next: Indicator = {
      ...previous,
      reviewerSignOff: {
        reviewerId: s.currentUserId,
        attestedAt,
        note: note?.trim() || undefined,
      },
    };
    const auditEntry: AuditEntry = {
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: attestedAt,
      actorId: s.currentUserId,
      actorKind: "user",
      action: "verdict.reviewer_attested",
      resourceKind: "indicator",
      resourceId: indicatorId,
      justification: note?.trim() || undefined,
      modelVersion: "v0.3.1",
    };
    set({
      indicators: s.indicators.map((i) => (i.id === indicatorId ? next : i)),
      audit: [auditEntry, ...s.audit],
    });
  },

  hydratePersistenceCore: (payload) =>
    set((s) => {
      const snapshot = payload.snapshot;
      const users =
        snapshot.users.length > 0
          ? snapshot.users.map((u) => {
              const seed = s.users.find((x) => x.id === u.id);
              return seed ? { ...seed, ...u } : u;
            })
          : s.users;
      return {
        currentTenantId: payload.tenantId,
        tenantName: payload.tenantName,
        tenantSubscriptionId: payload.tenantSubscriptionId,
        tenantRegion: payload.tenantRegion,
        users,
        indicators: snapshot.indicators,
        evidence: snapshot.evidence,
        cases: snapshot.cases,
        integrations: snapshot.integrations,
        integrationSyncEvents: snapshot.integrationSyncEvents,
        events: snapshot.events,
        audit: snapshot.audit,
        servicePrincipals:
          snapshot.servicePrincipals.length > 0
            ? snapshot.servicePrincipals
            : s.servicePrincipals,
        webhooks:
          snapshot.webhooks.length > 0 ? snapshot.webhooks : s.webhooks,
        savedSearches:
          snapshot.savedSearches.length > 0
            ? snapshot.savedSearches
            : s.savedSearches,
        watchlists:
          snapshot.watchlists.length > 0 ? snapshot.watchlists : s.watchlists,
        threatGroups:
          snapshot.threatGroups.length > 0 ? snapshot.threatGroups : s.threatGroups,
        sources: snapshot.sources.length > 0 ? snapshot.sources : s.sources,
        intelligenceRequirements:
          snapshot.intelligenceRequirements.length > 0
            ? snapshot.intelligenceRequirements
            : s.intelligenceRequirements,
        dispositions:
          snapshot.dispositions.length > 0 ? snapshot.dispositions : s.dispositions,
        tenantAssets:
          snapshot.tenantAssets.length > 0 ? snapshot.tenantAssets : s.tenantAssets,
        workspaces:
          snapshot.workspaces.length > 0 ? snapshot.workspaces : s.workspaces,
        workspaceObservations:
          snapshot.workspaceObservations.length > 0
            ? snapshot.workspaceObservations
            : s.workspaceObservations,
        campaigns:
          snapshot.campaigns.length > 0 ? snapshot.campaigns : s.campaigns,
        vulnerabilities:
          snapshot.vulnerabilities.length > 0 ? snapshot.vulnerabilities : s.vulnerabilities,
        indicatorCveLinks:
          snapshot.indicatorCveLinks.length > 0
            ? snapshot.indicatorCveLinks
            : s.indicatorCveLinks,
        indicatorReports: loadIndicatorReports(payload.tenantId),
        sourceDocuments: loadSourceDocuments(payload.tenantId),
      };
    }),

  appendAudit: (a) => {
    const s = get();
    const auditEntry: AuditEntry = {
      ...a,
      id: `a_${Math.random().toString(36).slice(2, 10)}`,
      at: new Date().toISOString(),
    };
    set({ audit: [auditEntry, ...s.audit] });
    void syncAppendAudit({ actorId: s.currentUserId, auditEntry });
  },

  addIndicatorReport: (input) => {
    const record: import("./indicator-report").IndicatorReportRecord = {
      id: `irpt_${Math.random().toString(36).slice(2, 10)}`,
      indicatorId: input.indicatorId,
      generatedAt: input.payload.generatedAt,
      generatedBy: input.generatedBy,
      generatedByName: input.generatedByName,
      payload: input.payload,
    };
    set((s) => {
      const indicatorReports = [record, ...s.indicatorReports];
      saveIndicatorReports(s.currentTenantId, indicatorReports);
      return { indicatorReports };
    });
    return record;
  },

  updateIntelligenceRequirement: (irId, patch, justification) => {
    set((s) => {
      const target = s.intelligenceRequirements.find((ir) => ir.id === irId);
      if (!target) return s;
      return {
        intelligenceRequirements: s.intelligenceRequirements.map((ir) =>
          ir.id === irId ? { ...ir, ...patch } : ir
        ),
        audit: [
          {
            id: `a_${Math.random().toString(36).slice(2, 10)}`,
            at: new Date().toISOString(),
            actorId: s.currentUserId,
            actorKind: "user",
            action: "ir.updated",
            resourceKind: "intelligence_requirement",
            resourceId: irId,
            justification: justification ?? "Requirement updated",
          },
          ...s.audit,
        ],
      };
    });
    const updated = get().intelligenceRequirements.find((ir) => ir.id === irId);
    if (updated) {
      void syncUpdateIntelligenceRequirement({
        actorId: get().currentUserId,
        requirement: updated,
      });
    }
  },

  addIntelligenceRequirement: (input) => {
    const ir = buildIntelligenceRequirement(input);
    set((s) => ({
      intelligenceRequirements: [ir, ...s.intelligenceRequirements],
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "ir.created",
          resourceKind: "intelligence_requirement",
          resourceId: ir.id,
          justification: `Created ${ir.pir}`,
        },
        ...s.audit,
      ],
    }));
    void syncCreateIntelligenceRequirement({
      actorId: get().currentUserId,
      requirement: ir,
    });
    return ir;
  },

  updateIRMatchRule: (irId, rule, justification) => {
    set((s) => {
      const target = s.intelligenceRequirements.find((ir) => ir.id === irId);
      if (!target) return s;
      return {
        intelligenceRequirements: s.intelligenceRequirements.map((ir) =>
          ir.id === irId ? { ...ir, matchRule: rule } : ir
        ),
        audit: [
          {
            id: `a_${Math.random().toString(36).slice(2, 10)}`,
            at: new Date().toISOString(),
            actorId: s.currentUserId,
            actorKind: "user",
            action: "ir.match_rule_updated",
            resourceKind: "intelligence_requirement",
            resourceId: irId,
            justification: justification ?? "Match rule edited",
          },
          ...s.audit,
        ],
      };
    });
    const updated = get().intelligenceRequirements.find((ir) => ir.id === irId);
    if (updated) {
      void syncUpdateIntelligenceRequirement({
        actorId: get().currentUserId,
        requirement: updated,
      });
    }
  },

  updateThreatGroup: (groupId, patch, justification) => {
    set((s) => {
      const target = s.threatGroups.find((group) => group.id === groupId);
      if (!target) return s;
      return {
        threatGroups: s.threatGroups.map((group) =>
          group.id === groupId ? { ...group, ...patch } : group
        ),
        audit: [
          {
            id: `a_${Math.random().toString(36).slice(2, 10)}`,
            at: new Date().toISOString(),
            actorId: s.currentUserId,
            actorKind: "user",
            action: "threat_group.update",
            resourceKind: "threat_group",
            resourceId: groupId,
            justification: justification ?? "Threat actor record updated",
          },
          ...s.audit,
        ],
      };
    });
    const updated = get().threatGroups.find((group) => group.id === groupId);
    if (updated) {
      void syncUpdateThreatGroup({
        actorId: get().currentUserId,
        group: updated,
      });
    }
  },

  appendEvent: (e) => {
    const s = get();
    const events = appendEvent(s.events, e);
    void syncAppendEvent({ actorId: s.currentUserId, platformEvent: events[0] });
    set({ events });
  },

  currentUser: () => {
    const id = get().currentUserId;
    return get().users.find((u) => u.id === id)!;
  },

  evidenceFor: (indicatorId) => get().evidence.filter((e) => e.subjectId === indicatorId),

  sourcesById: () => {
    const map: Record<string, Source> = {};
    for (const s of get().sources) map[s.id] = s;
    return map;
  },
}));

// React hooks that derive values from the store without breaking referential
// equality. Using `useStore((s) => s.sourcesById())` directly causes an infinite
// re-render loop because the selector returns a fresh object on every call.
export function useSourcesMap(): Record<string, Source> {
  const sources = useStore((s) => s.sources);
  return useMemo(() => {
    const map: Record<string, Source> = {};
    for (const s of sources) map[s.id] = s;
    return map;
  }, [sources]);
}

export function useEvidenceByIndicatorId(): Map<string, Evidence[]> {
  const evidence = useStore((s) => s.evidence);
  return useMemo(() => indexEvidenceByIndicatorId(evidence), [evidence]);
}

export function useEvidenceFor(indicatorId: string): Evidence[] {
  const byIndicatorId = useEvidenceByIndicatorId();
  return useMemo(
    () => byIndicatorId.get(indicatorId) ?? [],
    [byIndicatorId, indicatorId]
  );
}

export function useVulnerabilityEvidenceFor(vulnerabilityId: string): Evidence[] {
  const evidence = useStore((s) => s.evidence);
  return useMemo(
    () =>
      evidence.filter(
        (e) => e.subjectId === vulnerabilityId && e.subjectKind === "vulnerability"
      ),
    [evidence, vulnerabilityId]
  );
}

export function useSyncEventsFor(integrationId: string): IntegrationSyncEvent[] {
  const events = useStore((s) => s.integrationSyncEvents);
  return useMemo(
    () =>
      events
        .filter((e) => e.integrationId === integrationId)
        .sort((a, b) => (b.at > a.at ? 1 : -1)),
    [events, integrationId]
  );
}
