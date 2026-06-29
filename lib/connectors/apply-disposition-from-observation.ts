import { controlKindForIntegration } from "./control-kind";
import { mapNativeBypassCause } from "./workspace-observation-map";
import type { NormalizedWorkspaceObservation } from "./types";
import type { BypassCause, Disposition, Indicator, Integration } from "../types";

export function dispositionIdForTelemetry(
  integrationId: string,
  indicatorId: string
): string {
  return `disp_telemetry_${integrationId}_${indicatorId}`;
}

/** Build or refresh a telemetry-derived disposition from a workspace observation. */
export function dispositionFromWorkspaceObservation(input: {
  observation: NormalizedWorkspaceObservation;
  integration: Integration;
  indicator: Indicator;
}): Disposition | null {
  const { observation, integration, indicator } = input;
  if (!observation.dispositionOutcome) return null;

  const bypassCause =
    observation.dispositionOutcome === "bypassed"
      ? mapNativeBypassCause(observation.nativeBypassCause, integration.bypassCauseMapping)
      : undefined;

  const encounterCount = Math.max(observation.encounterCount, 1);
  const blockCount =
    observation.dispositionOutcome === "blocked" ? encounterCount : 0;

  return {
    id: dispositionIdForTelemetry(integration.id, indicator.id),
    indicatorId: indicator.id,
    controlId: integration.id,
    controlKind: controlKindForIntegration(integration.kind),
    deployedAt:
      observation.firstObservedAt ??
      observation.lastObservedAt ??
      new Date().toISOString(),
    outcome: observation.dispositionOutcome,
    bypassCause,
    analystConfirmed: false,
    encounterCount,
    blockCount,
    lastEncounterAt: observation.lastObservedAt,
    notes: `Ingested from ${integration.displayName} encounter telemetry.`,
  };
}

export function mergeTelemetryDisposition(
  existing: Disposition | undefined,
  incoming: Disposition
): Disposition {
  if (!existing) return incoming;
  if (existing.analystConfirmed) {
    return {
      ...existing,
      encounterCount: Math.max(existing.encounterCount, incoming.encounterCount),
      blockCount: Math.max(existing.blockCount, incoming.blockCount),
      lastEncounterAt: maxIso(existing.lastEncounterAt, incoming.lastEncounterAt),
    };
  }
  return {
    ...incoming,
    encounterCount: Math.max(existing.encounterCount, incoming.encounterCount),
    blockCount: Math.max(existing.blockCount, incoming.blockCount),
    lastEncounterAt: maxIso(existing.lastEncounterAt, incoming.lastEncounterAt),
    deployedAt: existing.deployedAt ?? incoming.deployedAt,
  };
}

function maxIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

export function bypassCausesFromObservations(
  observations: NormalizedWorkspaceObservation[],
  mapping?: Record<string, BypassCause>
): BypassCause[] {
  const set = new Set<BypassCause>();
  for (const obs of observations) {
    if (obs.dispositionOutcome !== "bypassed") continue;
    const cause = mapNativeBypassCause(obs.nativeBypassCause, mapping);
    if (cause) set.add(cause);
  }
  return [...set];
}
