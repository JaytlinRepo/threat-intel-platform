// Zustand store — in-memory session state. Holds seeded data plus session mutations
// (new submissions, role switch, audit appends). Resets on full reload.

import { useMemo } from "react";
import { create } from "zustand";
import type {
  AuditEntry,
  Case,
  Disposition,
  Evidence,
  Indicator,
  IntelligenceRequirement,
  Role,
  Source,
  ThreatGroup,
  User,
  Campaign,
} from "./types";
import {
  seedAudit,
  seedCampaigns,
  seedCases,
  seedDispositions,
  seedEvidence,
  seedIndicators,
  seedIRs,
  seedSources,
  seedThreatGroups,
  seedUsers,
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

  // Mutations
  addIndicator: (i: Indicator, e: Evidence[]) => void;
  promoteIndicator: (id: string) => void;
  appendAudit: (a: Omit<AuditEntry, "id" | "at">) => void;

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
