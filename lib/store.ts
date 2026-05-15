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
} from "./types";
import { appendEvent } from "./events";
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
} from "./seed";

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
  addServicePrincipal: (sp: ServicePrincipal) => void;
  revokeServicePrincipal: (id: string) => void;
  addWebhook: (w: WebhookSubscription) => void;
  removeWebhook: (id: string) => void;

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
  auditDestination: seedAuditDestination,
  idpConfig: seedIdpConfig,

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
