// Zustand store — in-memory session state. Holds seeded data plus session mutations
// (new submissions, role switch, audit appends). Resets on full reload.

import { useMemo } from "react";
import { create } from "zustand";
import type {
  AuditDestination,
  AuditEntry,
  Case,
  Disposition,
  Evidence,
  IdpConfig,
  Indicator,
  Integration,
  IntegrationKind,
  IntegrationSyncEvent,
  IntelligenceRequirement,
  PlatformEvent,
  Role,
  ServicePrincipal,
  Source,
  ThreatGroup,
  User,
  Campaign,
  WebhookSubscription,
  SavedSearch,
  Watchlist,
} from "./types";
import { appendEvent } from "./events";
import {
  createDemoTenantData,
  createEmptyTenantData,
  resolveInitialTenantData,
} from "./tenant-bootstrap";
import {
  createIntegrationFromCatalog,
  getCatalogEntry,
} from "./integration-catalog";

const initialTenant = resolveInitialTenantData();

// Indicator values aren't shown verbatim in the event log — analysts get a
// short hint for context, the full value lives on the indicator record.
function redactValue(value: string): string {
  if (value.length <= 24) return value;
  return `${value.slice(0, 12)}…${value.slice(-8)}`;
}

interface StoreState {
  // Identity / context
  currentUserId: string;
  setCurrentUser: (id: string) => void;
  setCurrentRole: (role: Role) => void;

  // Tenant identity (for the per-tenant isolation banner)
  tenantName: string;
  tenantSubscriptionId: string;
  tenantRegion: string;

  // Data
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

  // Integrations + plumbing
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  servicePrincipals: ServicePrincipal[];
  webhooks: WebhookSubscription[];
  savedSearches: SavedSearch[];
  watchlists: Watchlist[];
  auditDestination: AuditDestination;
  idpConfig: IdpConfig;

  // Mutations
  addIndicator: (i: Indicator, e: Evidence[]) => void;
  promoteIndicator: (id: string) => void;
  appendAudit: (a: Omit<AuditEntry, "id" | "at">) => void;
  appendEvent: (e: Omit<PlatformEvent, "id" | "at"> & { at?: string }) => void;

  // User-editable profile fields (full name, position title) — role is NOT
  // user-editable; admins assign that via /profile/roles.
  updateUserProfile: (id: string, patch: Pick<Partial<User>, "fullName" | "positionTitle">) => void;

  // Case mutations (§9 — open / suspend / resolve / notes / timeline)
  addCase: (c: Case) => void;
  updateCase: (id: string, patch: Partial<Case>) => void;

  // Intelligence-requirement mutations
  updateIRMatchRule: (
    irId: string,
    rule: import("./types").IRMatchRule | undefined,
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
  loadDemoDataset: () => void;
  resetToEmptyTenant: () => void;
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
  }) => {
    indicatorsCreated: number;
    indicatorsUpdated: number;
    evidenceCreated: number;
  };
  addServicePrincipal: (sp: ServicePrincipal) => void;
  revokeServicePrincipal: (id: string) => void;
  addWebhook: (w: WebhookSubscription) => void;
  removeWebhook: (id: string) => void;
  addSavedSearch: (s: SavedSearch) => void;
  removeSavedSearch: (id: string) => void;
  addWatchlist: (w: Watchlist) => void;
  removeWatchlist: (id: string) => void;

  // Helpers
  currentUser: () => User;
  evidenceFor: (indicatorId: string) => Evidence[];
  sourcesById: () => Record<string, Source>;
}

export const useStore = create<StoreState>((set, get) => ({
  currentUserId: "u_priya",
  setCurrentUser: (id) => set({ currentUserId: id }),
  setCurrentRole: (role) =>
    set((s) => ({
      users: s.users.map((u) => (u.id === s.currentUserId ? { ...u, role } : u)),
    })),

  tenantName: "Acme Financial — Production",
  tenantSubscriptionId: "sub-acme-fin-prod-7f8e",
  tenantRegion: "East US 2",

  users: initialTenant.users,
  indicators: initialTenant.indicators,
  evidence: initialTenant.evidence,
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
  webhooks: initialTenant.webhooks,
  savedSearches: initialTenant.savedSearches,
  watchlists: initialTenant.watchlists,
  auditDestination: initialTenant.auditDestination,
  idpConfig: initialTenant.idpConfig,

  pauseIntegration: (id) =>
    set((s) => ({
      integrations: s.integrations.map((i) =>
        i.id === id ? { ...i, status: "paused" as const, updatedAt: new Date().toISOString() } : i
      ),
      events: appendEvent(s.events, {
        kind: "integration.paused",
        actorId: s.currentUserId,
        scope: { kind: "integration", id },
        payload: { integrationId: id },
      }),
    })),
  resumeIntegration: (id) =>
    set((s) => ({
      integrations: s.integrations.map((i) =>
        i.id === id ? { ...i, status: "healthy" as const, updatedAt: new Date().toISOString() } : i
      ),
      events: appendEvent(s.events, {
        kind: "integration.resumed",
        actorId: s.currentUserId,
        scope: { kind: "integration", id },
        payload: { integrationId: id },
      }),
    })),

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
    return integration;
  },

  loadDemoDataset: () => {
    set(createDemoTenantData());
  },

  resetToEmptyTenant: () => {
    set(createEmptyTenantData());
  },

  ingestNormalizedClaims: (input) => {
    // Upsert returns counts so the caller can render a summary. We do the
    // computation outside `set` so the read shape is the source of truth.
    let indicatorsCreated = 0;
    let indicatorsUpdated = 0;
    let evidenceCreated = 0;

    set((s) => {
      const now = new Date().toISOString();
      const nextIndicators = [...s.indicators];
      const nextEvidence = [...s.evidence];

      // Index existing indicators by value so re-pulls deduplicate correctly.
      // Vendor `externalId` distinguishes the evidence claim; the indicator
      // itself is identified by its value (an IP doesn't change between pulls).
      const indByValue = new Map(nextIndicators.map((i) => [i.value, i] as const));

      // Index existing evidence by externalId to avoid double-inserting the
      // same vendor claim on a subsequent pull. We encode the vendor's
      // externalId into the evidence id so the lookup is O(1).
      const evByExternalId = new Set(
        nextEvidence.filter((e) => e.id.startsWith("ev_ext_")).map((e) => e.id)
      );

      for (const claim of input.claims) {
        // 1. Indicator upsert.
        const existing = indByValue.get(claim.indicatorValue);
        if (!existing) {
          const newIndicator = {
            id: `ind_${Math.random().toString(36).slice(2, 8)}`,
            type: claim.indicatorType,
            value: claim.indicatorValue,
            state: "provisional" as const,
            createdAt: claim.observedAt,
            submittedBy: input.sourceId,
            sensitivity: "TLP:AMBER" as const,
            activityClass: "unknown" as const,
            tags: claim.hints?.tags ?? [],
            threatGroupIds: claim.hints?.threatGroupIds ?? [],
            campaignIds: [],
            internalObservation: false,
            isMassScanner: claim.hints?.isMassScanner ?? false,
            mitreTechniques: claim.hints?.mitreTechniques,
          };
          nextIndicators.push(newIndicator);
          indByValue.set(claim.indicatorValue, newIndicator);
          indicatorsCreated += 1;
        } else {
          // Merge hints into the existing record. Mass-scanner promotes once
          // set; tags + techniques union without dropping prior values.
          const mergedTags = Array.from(
            new Set([...(existing.tags ?? []), ...(claim.hints?.tags ?? [])])
          );
          const mergedTechniques = Array.from(
            new Set([
              ...(existing.mitreTechniques ?? []),
              ...(claim.hints?.mitreTechniques ?? []),
            ])
          );
          const mergedGroups = Array.from(
            new Set([
              ...existing.threatGroupIds,
              ...(claim.hints?.threatGroupIds ?? []),
            ])
          );
          const updated = {
            ...existing,
            tags: mergedTags,
            mitreTechniques: mergedTechniques.length > 0 ? mergedTechniques : existing.mitreTechniques,
            threatGroupIds: mergedGroups,
            isMassScanner: existing.isMassScanner || (claim.hints?.isMassScanner ?? false),
          };
          const idx = nextIndicators.findIndex((i) => i.id === existing.id);
          if (idx >= 0) nextIndicators[idx] = updated;
          indByValue.set(claim.indicatorValue, updated);
          indicatorsUpdated += 1;
        }

        // 2. Evidence — idempotent on the vendor's externalId.
        const evId = `ev_ext_${claim.externalId.replace(/[^a-z0-9]+/gi, "_")}`;
        if (evByExternalId.has(evId)) continue;
        const indicatorId = indByValue.get(claim.indicatorValue)!.id;
        nextEvidence.push({
          id: evId,
          subjectId: indicatorId,
          subjectKind: "indicator",
          claimType: claim.claimType,
          claimValue: claim.claimSummary,
          sourceId: input.sourceId,
          sourceConfidence: claim.sourceConfidence,
          observedAt: claim.observedAt,
          assertedAt: claim.assertedAt,
          isTransitive: false,
          chainOfCustody: [{ at: now, by: input.sourceId, action: "ingested" }],
          signal: claim.signal,
        });
        evByExternalId.add(evId);
        evidenceCreated += 1;
      }

      // 3. Sync event + integration counters.
      const syncEvent = {
        id: `iev_${Math.random().toString(36).slice(2, 10)}`,
        integrationId: input.integrationId,
        at: now,
        direction: "pull" as const,
        outcome: input.outcome,
        durationMs: input.durationMs,
        recordCount: input.claims.length,
        errorMessage: input.errorMessage,
      };
      const nextIntegrations = s.integrations.map((i) => {
        if (i.id !== input.integrationId) return i;
        return {
          ...i,
          lastPullAt: now,
          pullCount24h: i.pullCount24h + input.claims.length,
          errorCount24h:
            input.outcome === "failure" ? i.errorCount24h + 1 : i.errorCount24h,
          quotaUsedPct: input.quotaUsedPct ?? i.quotaUsedPct,
          status:
            input.outcome === "failure"
              ? ("degraded" as const)
              : input.outcome === "success"
              ? ("healthy" as const)
              : i.status,
          updatedAt: now,
        };
      });

      return {
        indicators: nextIndicators,
        evidence: nextEvidence,
        integrationSyncEvents: [syncEvent, ...s.integrationSyncEvents],
        integrations: nextIntegrations,
        audit: [
          {
            id: `a_${Math.random().toString(36).slice(2, 10)}`,
            at: now,
            actorId: s.currentUserId,
            actorKind: "user" as const,
            action: "evidence.add" as const,
            resourceKind: "integration",
            resourceId: input.integrationId,
            justification: `Connector pull · ${indicatorsCreated} new + ${indicatorsUpdated} updated · ${evidenceCreated} claims`,
          },
          ...s.audit,
        ],
      };
    });

    return { indicatorsCreated, indicatorsUpdated, evidenceCreated };
  },

  addServicePrincipal: (sp) =>
    set((s) => ({
      servicePrincipals: [sp, ...s.servicePrincipals],
      events: appendEvent(s.events, {
        kind: "service_principal.added",
        actorId: s.currentUserId,
        scope: { kind: "service_principal", id: sp.id },
        payload: { servicePrincipalId: sp.id },
      }),
    })),
  revokeServicePrincipal: (id) =>
    set((s) => ({
      servicePrincipals: s.servicePrincipals.map((sp) =>
        sp.id === id ? { ...sp, status: "revoked" as const } : sp
      ),
      events: appendEvent(s.events, {
        kind: "service_principal.revoked",
        actorId: s.currentUserId,
        scope: { kind: "service_principal", id },
        payload: { servicePrincipalId: id },
      }),
    })),
  addWebhook: (w) =>
    set((s) => ({
      webhooks: [w, ...s.webhooks],
      events: appendEvent(s.events, {
        kind: "webhook.added",
        actorId: s.currentUserId,
        scope: { kind: "webhook", id: w.id },
        payload: { webhookId: w.id },
      }),
    })),
  removeWebhook: (id) =>
    set((s) => ({
      webhooks: s.webhooks.filter((w) => w.id !== id),
      events: appendEvent(s.events, {
        kind: "webhook.removed",
        actorId: s.currentUserId,
        scope: { kind: "webhook", id },
        payload: { webhookId: id },
      }),
    })),

  addSavedSearch: (search) =>
    set((s) => ({
      savedSearches: [search, ...s.savedSearches],
    })),
  removeSavedSearch: (id) =>
    set((s) => ({
      savedSearches: s.savedSearches.filter((x) => x.id !== id),
    })),
  addWatchlist: (watchlist) =>
    set((s) => ({
      watchlists: [watchlist, ...s.watchlists],
    })),
  removeWatchlist: (id) =>
    set((s) => ({
      watchlists: s.watchlists.filter((w) => w.id !== id),
    })),

  updateUserProfile: (id, patch) =>
    set((s) => ({
      users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    })),

  addCase: (c) =>
    set((s) => ({
      cases: [c, ...s.cases],
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "case.create",
          resourceKind: "case",
          resourceId: c.id,
        },
        ...s.audit,
      ],
      events: appendEvent(s.events, {
        kind: "case.created",
        actorId: s.currentUserId,
        scope: { kind: "case", id: c.id },
        payload: {
          caseId: c.id,
          indicatorIds: c.indicatorIds,
          severity: c.severity,
        },
      }),
    })),
  updateCase: (id, patch) =>
    set((s) => {
      const previous = s.cases.find((c) => c.id === id);
      const updatedCases = s.cases.map((c) => (c.id === id ? { ...c, ...patch } : c));
      const auditEntry: AuditEntry = {
        id: `a_${Math.random().toString(36).slice(2, 10)}`,
        at: new Date().toISOString(),
        actorId: s.currentUserId,
        actorKind: "user",
        action: patch.status ? "case.state_change" : "case.update",
        resourceKind: "case",
        resourceId: id,
      };
      let events = s.events;
      if (patch.status && previous && previous.status !== patch.status) {
        events = appendEvent(events, {
          kind: "case.state_changed",
          actorId: s.currentUserId,
          scope: { kind: "case", id },
          payload: { caseId: id, from: previous.status, to: patch.status },
        });
      }
      if (patch.notes && previous) {
        const previousNoteIds = new Set((previous.notes ?? []).map((n) => n.id));
        const newNote = patch.notes.find((n) => !previousNoteIds.has(n.id));
        if (newNote) {
          events = appendEvent(events, {
            kind: "case.note_added",
            actorId: newNote.authorId,
            scope: { kind: "case", id },
            payload: { caseId: id, noteId: newNote.id, mentions: newNote.mentions },
          });
        }
      }
      return { cases: updatedCases, audit: [auditEntry, ...s.audit], events };
    }),

  addIndicator: (i, e) =>
    set((s) => ({
      indicators: [i, ...s.indicators],
      evidence: [...s.evidence, ...e],
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: "indicator.submit",
          resourceKind: "indicator",
          resourceId: i.id,
        },
        ...s.audit,
      ],
      events: appendEvent(s.events, {
        kind: "indicator.submitted",
        actorId: s.currentUserId,
        scope: { kind: "indicator", id: i.id },
        payload: {
          indicatorId: i.id,
          indicatorType: i.type,
          valueRedacted: redactValue(i.value),
          verdictScore: 50,
        },
      }),
    })),

  promoteIndicator: (id) =>
    set((s) => {
      const previous = s.indicators.find((i) => i.id === id);
      return {
        indicators: s.indicators.map((i) =>
          i.id === id ? { ...i, state: "published" } : i
        ),
        audit: [
          {
            id: `a_${Math.random().toString(36).slice(2, 10)}`,
            at: new Date().toISOString(),
            actorId: s.currentUserId,
            actorKind: "user",
            action: "indicator.promote",
            resourceKind: "indicator",
            resourceId: id,
          },
          ...s.audit,
        ],
        events: previous
          ? appendEvent(s.events, {
              kind: "indicator.promoted",
              actorId: s.currentUserId,
              scope: { kind: "indicator", id },
              payload: {
                indicatorId: id,
                fromState: previous.state,
                toState: "published",
              },
            })
          : s.events,
      };
    }),

  appendAudit: (a) =>
    set((s) => ({
      audit: [
        {
          ...a,
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
        },
        ...s.audit,
      ],
    })),

  updateIRMatchRule: (irId, rule, justification) =>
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
    }),

  appendEvent: (e) =>
    set((s) => ({
      events: appendEvent(s.events, e),
    })),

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

export function useEvidenceFor(indicatorId: string): Evidence[] {
  const evidence = useStore((s) => s.evidence);
  return useMemo(
    () => evidence.filter((e) => e.subjectId === indicatorId),
    [evidence, indicatorId]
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
