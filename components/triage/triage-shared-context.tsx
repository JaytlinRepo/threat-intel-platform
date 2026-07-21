"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useCurrentUser } from "@/components/profile/use-current-user";
import { useStore, useSourcesMap, useEvidenceByIndicatorId } from "@/lib/store";
import type {
  Evidence,
  Integration,
  IntelligenceRequirement,
  Source,
  TenantAsset,
  TenantFeatures,
  ThreatGroup,
  User,
  Vulnerability,
  Workspace,
  WorkspaceObservation,
  IndicatorCveLink,
} from "@/lib/types";

export type TriageSharedState = {
  evidenceByIndicatorId: Map<string, Evidence[]>;
  sources: Record<string, Source>;
  irs: IntelligenceRequirement[];
  groups: ThreatGroup[];
  features: TenantFeatures;
  workspaces: Workspace[];
  integrations: Integration[];
  workspaceObservations: WorkspaceObservation[];
  tenantAssets: TenantAsset[];
  indicatorCveLinks: IndicatorCveLink[];
  vulnerabilities: Vulnerability[];
  user: User;
};

export const TriageSharedContext = createContext<TriageSharedState | null>(null);

/** One store subscription set for a list of TriageRows — avoids 12×N listeners. */
export function TriageSharedProvider({ children }: { children: ReactNode }) {
  const evidenceByIndicatorId = useEvidenceByIndicatorId();
  const sources = useSourcesMap();
  const irs = useStore((s) => s.intelligenceRequirements);
  const groups = useStore((s) => s.threatGroups);
  const features = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const integrations = useStore((s) => s.integrations);
  const workspaceObservations = useStore((s) => s.workspaceObservations);
  const tenantAssets = useStore((s) => s.tenantAssets);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const vulnerabilities = useStore((s) => s.vulnerabilities);
  const user = useCurrentUser();

  const value = useMemo((): TriageSharedState | null => {
    if (!user) return null;
    return {
      evidenceByIndicatorId,
      sources,
      irs,
      groups,
      features,
      workspaces,
      integrations,
      workspaceObservations,
      tenantAssets,
      indicatorCveLinks,
      vulnerabilities,
      user,
    };
  }, [
    evidenceByIndicatorId,
    sources,
    irs,
    groups,
    features,
    workspaces,
    integrations,
    workspaceObservations,
    tenantAssets,
    indicatorCveLinks,
    vulnerabilities,
    user,
  ]);

  if (!value) return null;

  return (
    <TriageSharedContext.Provider value={value}>{children}</TriageSharedContext.Provider>
  );
}

export function useTriageShared(): TriageSharedState {
  const ctx = useContext(TriageSharedContext);
  if (!ctx) {
    throw new Error("useTriageShared must be used within TriageSharedProvider");
  }
  return ctx;
}
