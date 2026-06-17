"use client";

import { useStore } from "@/lib/store";
import {
  canViewPartnerRollup,
  getParticipantWorkspaces,
  rollupPartnerObservations,
  type PartnerObservationRollup,
} from "@/lib/consortium-hub";
import type { Indicator } from "@/lib/types";
import { PartnerObservationBadge } from "./partner-observation-badge";

export function usePartnerRollup(indicator: Indicator): PartnerObservationRollup | null {
  const features = useStore((s) => s.tenantFeatures);
  const workspaces = useStore((s) => s.workspaces);
  const observations = useStore((s) => s.workspaceObservations);
  const integrations = useStore((s) => s.integrations);
  const user = useStore((s) => s.users.find((u) => u.id === s.currentUserId)!);

  if (!canViewPartnerRollup(user, features)) return null;
  const participants = getParticipantWorkspaces({
    workspaces,
    workspaceObservations: observations,
    integrations,
  });
  const integrationWorkspaceIds = integrations
    .map((i) => i.workspaceId)
    .filter((id): id is string => Boolean(id));
  return rollupPartnerObservations(indicator, observations, participants, {
    integrationWorkspaceIds,
  });
}

export function PartnerRollupBadge({ indicator }: { indicator: Indicator }) {
  const rollup = usePartnerRollup(indicator);
  if (!rollup) return null;
  return <PartnerObservationBadge rollup={rollup} />;
}
