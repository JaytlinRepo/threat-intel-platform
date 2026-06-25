// Consortium hub — cross-partner observation rollups for hub operators.
// Participant workspaces stay isolated; only hub operators see the fused view.

import type {
  Indicator,
  IndicatorType,
  TenantFeatures,
  User,
  Workspace,
  WorkspaceObservation,
} from "./types";

export interface PartnerObservationRollup {
  indicatorType: IndicatorType;
  indicatorValue: string;
  totalPartners: number;
  observedCount: number;
  /** Per-partner rows — only returned for hub-operator views. */
  breakdown: Array<{
    workspaceId: string;
    workspaceName: string;
    workspaceSlug: string;
    observed: boolean;
    encounterCount: number;
    lastObservedAt?: string;
    firstObservedAt?: string;
    dispositionOutcome?: WorkspaceObservation["dispositionOutcome"];
  }>;
}

export function isConsortiumHubEnabled(features: TenantFeatures): boolean {
  return features.consortiumHub;
}

/** Hub operators and admins (when hub is on) see cross-partner rollups. */
export function canViewPartnerRollup(user: User, features: TenantFeatures): boolean {
  if (!features.consortiumHub) return false;
  return Boolean(user.isHubOperator || user.role === "admin");
}

export function participantWorkspaces(workspaces: Workspace[]): Workspace[] {
  return workspaces.filter((w) => w.active);
}

/** Default minimum partners for the "multi-partner" queue filter. */
export const DEFAULT_MULTI_PARTNER_MIN = 2;

/** Build a display workspace when we see data before an admin registers the partner. */
export function inferWorkspaceFromId(id: string): Workspace {
  const slug = id.replace(/^ws_partner_/, "").replace(/^ws_/, "") || id;
  const name = slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return {
    id,
    name: name || id,
    slug,
    active: true,
  };
}

/** Union of registered workspaces + environments inferred from live data. */
export function resolveParticipantWorkspaces(
  workspaces: Workspace[],
  options?: {
    observations?: WorkspaceObservation[];
    integrationWorkspaceIds?: string[];
  }
): Workspace[] {
  const byId = new Map<string, Workspace>();
  for (const ws of participantWorkspaces(workspaces)) {
    byId.set(ws.id, ws);
  }

  const orphanIds = new Set<string>();
  for (const obs of options?.observations ?? []) {
    if (!byId.has(obs.workspaceId)) orphanIds.add(obs.workspaceId);
  }
  for (const id of options?.integrationWorkspaceIds ?? []) {
    if (id && !byId.has(id)) orphanIds.add(id);
  }
  for (const id of orphanIds) {
    byId.set(id, inferWorkspaceFromId(id));
  }

  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function getParticipantWorkspaces(input: {
  workspaces: Workspace[];
  workspaceObservations: WorkspaceObservation[];
  integrations: Array<{ workspaceId?: string }>;
}): Workspace[] {
  return resolveParticipantWorkspaces(input.workspaces, {
    observations: input.workspaceObservations,
    integrationWorkspaceIds: input.integrations
      .map((i) => i.workspaceId)
      .filter((id): id is string => Boolean(id)),
  });
}

/** Min observed partners for the multi-partner filter — scales with environment count. */
export function multiPartnerFilterThreshold(
  participantCount: number,
  preferredMin = DEFAULT_MULTI_PARTNER_MIN
): number {
  if (participantCount <= 1) return preferredMin;
  return Math.min(preferredMin, participantCount);
}

export function canUseMultiPartnerFilter(participantCount: number): boolean {
  return participantCount >= 2;
}

/** Highlight when an indicator is seen at multiple partners (dynamic threshold). */
export function isMultiPartnerSignal(rollup: PartnerObservationRollup): boolean {
  const min = multiPartnerFilterThreshold(rollup.totalPartners);
  return rollup.totalPartners >= 2 && rollup.observedCount >= min;
}

export function rollupPartnerObservations(
  indicator: Pick<Indicator, "type" | "value">,
  observations: WorkspaceObservation[],
  workspaces: Workspace[],
  options?: { integrationWorkspaceIds?: string[] }
): PartnerObservationRollup {
  const participants = resolveParticipantWorkspaces(workspaces, {
    observations,
    integrationWorkspaceIds: options?.integrationWorkspaceIds,
  });
  const matching = observations.filter(
    (o) => o.indicatorType === indicator.type && o.indicatorValue === indicator.value
  );
  const byWs = new Map<string, WorkspaceObservation[]>();
  for (const row of matching) {
    const list = byWs.get(row.workspaceId) ?? [];
    list.push(row);
    byWs.set(row.workspaceId, list);
  }

  const breakdown = participants.map((ws) => {
    const rows = byWs.get(ws.id) ?? [];
    const observed = rows.some((r) => r.observed);
    const encounterCount = rows.reduce((sum, r) => sum + r.encounterCount, 0);
    const lastObservedAt = rows.reduce<string | undefined>(
      (latest, r) =>
        !latest || (r.lastObservedAt && new Date(r.lastObservedAt) > new Date(latest))
          ? r.lastObservedAt
          : latest,
      undefined
    );
    const firstObservedAt = rows.reduce<string | undefined>(
      (earliest, r) => {
        const candidate = r.firstObservedAt ?? r.lastObservedAt;
        if (!candidate) return earliest;
        if (!earliest || new Date(candidate) < new Date(earliest)) return candidate;
        return earliest;
      },
      undefined
    );
    const dispositionOutcome = rows.find((r) => r.dispositionOutcome)?.dispositionOutcome;
    return {
      workspaceId: ws.id,
      workspaceName: ws.name,
      workspaceSlug: ws.slug,
      observed,
      encounterCount,
      firstObservedAt,
      lastObservedAt,
      dispositionOutcome,
    };
  });

  const observedCount = breakdown.filter((b) => b.observed).length;

  return {
    indicatorType: indicator.type,
    indicatorValue: indicator.value,
    totalPartners: participants.length,
    observedCount,
    breakdown,
  };
}

/** 0..1 signal for relevance ranking — multi-partner observation boosts priority. */
export function partnerBreadthScore(rollup: PartnerObservationRollup): number {
  if (rollup.totalPartners === 0) return 0;
  return rollup.observedCount / rollup.totalPartners;
}

export function observationsForUserWorkspace(
  indicator: Pick<Indicator, "type" | "value">,
  observations: WorkspaceObservation[],
  workspaceId: string | undefined
): WorkspaceObservation[] {
  if (!workspaceId) return [];
  return observations.filter(
    (o) =>
      o.workspaceId === workspaceId &&
      o.indicatorType === indicator.type &&
      o.indicatorValue === indicator.value
  );
}

/** Participant analyst: aggregated observation in their workspace (all integrations). */
export function observationForUserWorkspace(
  indicator: Pick<Indicator, "type" | "value">,
  observations: WorkspaceObservation[],
  workspaceId: string | undefined
): WorkspaceObservation | undefined {
  const rows = observationsForUserWorkspace(indicator, observations, workspaceId);
  if (rows.length === 0) return undefined;
  if (rows.length === 1) return rows[0];

  const observed = rows.some((r) => r.observed);
  return {
    id: rows[0].id,
    workspaceId: rows[0].workspaceId,
    indicatorType: rows[0].indicatorType,
    indicatorValue: rows[0].indicatorValue,
    observed,
    encounterCount: rows.reduce((sum, r) => sum + r.encounterCount, 0),
    firstObservedAt: rows.reduce<string | undefined>((earliest, r) => {
      const candidate = r.firstObservedAt ?? r.lastObservedAt;
      if (!candidate) return earliest;
      if (!earliest || new Date(candidate) < new Date(earliest)) return candidate;
      return earliest;
    }, undefined),
    lastObservedAt: rows.reduce<string | undefined>(
      (latest, r) =>
        !latest || (r.lastObservedAt && new Date(r.lastObservedAt) > new Date(latest))
          ? r.lastObservedAt
          : latest,
      undefined
    ),
    dispositionOutcome: rows.find((r) => r.dispositionOutcome)?.dispositionOutcome,
  };
}

export function matchesMultiPartnerFilter(
  rollup: PartnerObservationRollup,
  minPartners: number
): boolean {
  return rollup.observedCount >= minPartners;
}
