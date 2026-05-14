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
  Role,
  ServicePrincipal,
  Source,
  ThreatGroup,
  User,
  Campaign,
  WebhookSubscription,
} from "./types";
import {
  seedAudit,
  seedAuditDestination,
  seedCampaigns,
  seedCases,
  seedDispositions,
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

  // User-editable profile fields (full name, position title) — role is NOT
  // user-editable; admins assign that via /profile/roles.
  updateUserProfile: (id: string, patch: Pick<Partial<User>, "fullName" | "positionTitle">) => void;

  // Case mutations (§9 — open / suspend / resolve / notes / timeline)
  addCase: (c: Case) => void;
  updateCase: (id: string, patch: Partial<Case>) => void;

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
    })),
  resumeIntegration: (id) =>
    set((s) => ({
      integrations: s.integrations.map((i) =>
        i.id === id ? { ...i, status: "healthy" as const, updatedAt: new Date().toISOString() } : i
      ),
    })),
  addServicePrincipal: (sp) =>
    set((s) => ({ servicePrincipals: [sp, ...s.servicePrincipals] })),
  revokeServicePrincipal: (id) =>
    set((s) => ({
      servicePrincipals: s.servicePrincipals.map((sp) =>
        sp.id === id ? { ...sp, status: "revoked" as const } : sp
      ),
    })),
  addWebhook: (w) => set((s) => ({ webhooks: [w, ...s.webhooks] })),
  removeWebhook: (id) =>
    set((s) => ({ webhooks: s.webhooks.filter((w) => w.id !== id) })),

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
    })),
  updateCase: (id, patch) =>
    set((s) => ({
      cases: s.cases.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      audit: [
        {
          id: `a_${Math.random().toString(36).slice(2, 10)}`,
          at: new Date().toISOString(),
          actorId: s.currentUserId,
          actorKind: "user",
          action: patch.status ? "case.state_change" : "case.update",
          resourceKind: "case",
          resourceId: id,
        },
        ...s.audit,
      ],
    })),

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
    })),

  promoteIndicator: (id) =>
    set((s) => ({
      indicators: s.indicators.map((i) => (i.id === id ? { ...i, state: "published" } : i)),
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
    })),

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
