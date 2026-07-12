// Bridge D&R workspace observations (Splunk ES, etc.) into Layer 1 scoring
// as network_telemetry evidence + internalObservation flags on the Indicator.

import { sourceIdForKind } from "@/lib/integration-catalog";
import { indicatorLookupKey, normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { reconcileIndicatorTenantSignals } from "@/lib/connectors/ingest-scoring";
import type { NormalizedWorkspaceObservation } from "./types";
import type {
  DispositionOutcome,
  Evidence,
  Indicator,
  Integration,
} from "@/lib/types";

const THREAT_DISPOSITIONS = new Set<DispositionOutcome>([
  "blocked",
  "bypassed",
  "pending",
]);

/** Synthesize a provisional Indicator from a control-bypass observation — a
 *  known-bad your controls let through that the tenant wasn't yet tracking.
 *  Marked internalObservation + internalBypassed so it lands in the act-now
 *  inbox immediately; state "provisional" so analysts can confirm/deprecate it. */
export function makeProvisionalIndicatorFromObservation(
  obs: NormalizedWorkspaceObservation,
  submittedBy: string,
  now: string = new Date().toISOString()
): Indicator {
  const value = normalizeIndicatorValue(obs.indicatorType, obs.indicatorValue);
  const slug = value.replace(/[^a-z0-9]+/gi, "_").slice(0, 48);
  return {
    id: `ind_auto_${obs.indicatorType}_${slug}`,
    type: obs.indicatorType,
    value,
    state: "provisional",
    createdAt: now,
    submittedBy,
    sensitivity: "TLP:AMBER",
    activityClass: "unknown",
    tags: ["auto-created", "control-bypass"],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: true,
    internalObservationCount: obs.encounterCount,
    internalBypassed: true,
    isMassScanner: false,
    description:
      "Auto-created from a control bypass in tenant telemetry — a known-bad your controls let through that wasn't yet tracked. Confirm scope or deprecate.",
  };
}

export function workspaceObservationQualifiesForScoring(
  obs: Pick<
    NormalizedWorkspaceObservation,
    "observed" | "encounterCount" | "dispositionOutcome"
  >
): boolean {
  if (obs.dispositionOutcome === "false_positive" || obs.dispositionOutcome === "no_encounter") {
    return false;
  }
  if (obs.encounterCount > 0) return true;
  return Boolean(
    obs.observed && obs.dispositionOutcome && THREAT_DISPOSITIONS.has(obs.dispositionOutcome)
  );
}

/** Distinct analyst workspace ids — observations here affect tenant scoring. */
export function localTenantWorkspaceIds(
  users: Array<{ workspaceId?: string }>
): string[] {
  return [
    ...new Set(users.map((u) => u.workspaceId).filter((id): id is string => Boolean(id))),
  ];
}

/** Partner hub workspaces roll up for consortium views; only local workspaces move scores. */
export function workspaceObservationAffectsTenantScoring(
  obs: Pick<NormalizedWorkspaceObservation, "workspaceId">,
  options: {
    tenantWorkspaceIds: string[];
    consortiumHubEnabled: boolean;
    integrationWorkspaceId?: string;
  }
): boolean {
  if (options.tenantWorkspaceIds.includes(obs.workspaceId)) return true;
  if (
    options.integrationWorkspaceId &&
    options.integrationWorkspaceId === obs.workspaceId
  ) {
    return true;
  }
  if (options.consortiumHubEnabled && obs.workspaceId.startsWith("ws_partner_")) {
    return false;
  }
  if (options.consortiumHubEnabled) return false;
  return true;
}

export function telemetryEvidenceExternalId(input: {
  integrationId: string;
  workspaceId: string;
  indicatorType: string;
  indicatorValue: string;
}): string {
  return `telemetry:${input.integrationId}:${input.workspaceId}:${input.indicatorType}:${input.indicatorValue}`;
}

export function externalEvidenceId(externalId: string): string {
  return `ev_ext_${externalId.replace(/[^a-z0-9]+/gi, "_")}`;
}

export function sourceConfidenceFromObservation(
  obs: Pick<NormalizedWorkspaceObservation, "encounterCount" | "dispositionOutcome">
): number {
  const base =
    obs.dispositionOutcome === "bypassed"
      ? 0.95
      : obs.dispositionOutcome === "blocked"
        ? 0.9
        : obs.dispositionOutcome === "pending"
          ? 0.78
          : 0.85;
  const volumeBoost = Math.min(0.05, Math.log10(Math.max(1, obs.encounterCount)) * 0.02);
  return Math.min(0.98, base + volumeBoost);
}

export function buildTelemetryClaimSummary(
  obs: NormalizedWorkspaceObservation,
  integrationLabel: string
): string {
  const parts = [
    `${integrationLabel}: ${obs.encounterCount} encounter${obs.encounterCount === 1 ? "" : "s"} in your environment`,
  ];
  if (obs.dispositionOutcome) {
    parts.push(`disposition ${obs.dispositionOutcome.replace(/_/g, " ")}`);
  }
  if (obs.lastObservedAt) {
    parts.push(`last seen ${obs.lastObservedAt}`);
  }
  return parts.join(" · ");
}

export interface ApplyWorkspaceObservationScoringInput {
  integration: Integration;
  actorId: string;
  observations: NormalizedWorkspaceObservation[];
  indicators: Indicator[];
  evidence: Evidence[];
  tenantWorkspaceIds: string[];
  consortiumHubEnabled: boolean;
  now?: string;
}

export interface ApplyWorkspaceObservationScoringResult {
  evidenceToCreate: Evidence[];
  evidenceToUpdate: Evidence[];
  indicatorsToUpdate: Indicator[];
  telemetryEvidenceCreated: number;
  telemetryEvidenceUpdated: number;
}

export function applyWorkspaceObservationScoring(
  input: ApplyWorkspaceObservationScoringInput
): ApplyWorkspaceObservationScoringResult {
  const now = input.now ?? new Date().toISOString();
  const sourceId = sourceIdForKind(input.integration.kind);
  const integrationLabel = input.integration.displayName;
  const indByKey = new Map(
    input.indicators.map((i) => [indicatorLookupKey(i.type, i.value), i] as const)
  );
  const evidenceById = new Map(input.evidence.map((e) => [e.id, e]));

  const evidenceToCreate: Evidence[] = [];
  const evidenceToUpdate: Evidence[] = [];
  const indicatorsToUpdate: Indicator[] = [];
  const touchedIndicatorIds = new Set<string>();
  const maxEncountersByIndicator = new Map<string, number>();
  const bypassedIndicatorIds = new Set<string>();

  let telemetryEvidenceCreated = 0;
  let telemetryEvidenceUpdated = 0;

  for (const obs of input.observations) {
    if (!workspaceObservationQualifiesForScoring(obs)) continue;
    if (
      !workspaceObservationAffectsTenantScoring(obs, {
        tenantWorkspaceIds: input.tenantWorkspaceIds,
        consortiumHubEnabled: input.consortiumHubEnabled,
        integrationWorkspaceId: input.integration.workspaceId,
      })
    ) {
      continue;
    }

    const obsValue = normalizeIndicatorValue(obs.indicatorType, obs.indicatorValue);
    const indicator = indByKey.get(indicatorLookupKey(obs.indicatorType, obsValue));
    if (!indicator) continue;

    const externalId = telemetryEvidenceExternalId({
      integrationId: input.integration.id,
      workspaceId: obs.workspaceId,
      indicatorType: obs.indicatorType,
      indicatorValue: obsValue,
    });
    const evId = externalEvidenceId(externalId);
    const observedAt = obs.lastObservedAt ?? now;
    const claimValue = buildTelemetryClaimSummary(obs, integrationLabel);
    const sourceConfidence = sourceConfidenceFromObservation(obs);

    const existing = evidenceById.get(evId);
    if (existing) {
      const updated: Evidence = {
        ...existing,
        claimValue,
        sourceConfidence,
        observedAt,
        assertedAt: now,
        signal: "supporting",
        chainOfCustody: [
          ...existing.chainOfCustody,
          { at: now, by: input.actorId, action: "ingested" },
        ],
      };
      evidenceToUpdate.push(updated);
      evidenceById.set(evId, updated);
      telemetryEvidenceUpdated += 1;
    } else {
      const created: Evidence = {
        id: evId,
        subjectId: indicator.id,
        subjectKind: "indicator",
        claimType: "network_telemetry",
        claimValue,
        sourceId,
        sourceConfidence,
        observedAt,
        assertedAt: now,
        isTransitive: false,
        chainOfCustody: [{ at: now, by: sourceId, action: "ingested" }],
        signal: "supporting",
      };
      evidenceToCreate.push(created);
      evidenceById.set(evId, created);
      telemetryEvidenceCreated += 1;
    }

    touchedIndicatorIds.add(indicator.id);
    maxEncountersByIndicator.set(
      indicator.id,
      Math.max(maxEncountersByIndicator.get(indicator.id) ?? 0, obs.encounterCount)
    );
    if (obs.dispositionOutcome === "bypassed") bypassedIndicatorIds.add(indicator.id);
  }

  const mergedEvidence = [
    ...input.evidence.filter((e) => !evidenceToUpdate.some((u) => u.id === e.id)),
    ...evidenceToUpdate,
    ...evidenceToCreate,
  ];

  for (const indId of touchedIndicatorIds) {
    const indicator = input.indicators.find((i) => i.id === indId);
    if (!indicator) continue;
    const reconciled = reconcileIndicatorTenantSignals(indicator, mergedEvidence);
    const encounterTotal = maxEncountersByIndicator.get(indId) ?? 0;
    indicatorsToUpdate.push({
      ...reconciled,
      internalObservation: true,
      internalObservationCount: Math.max(
        reconciled.internalObservationCount ?? 0,
        encounterTotal
      ),
      internalBypassed: reconciled.internalBypassed || bypassedIndicatorIds.has(indId),
    });
  }

  return {
    evidenceToCreate,
    evidenceToUpdate,
    indicatorsToUpdate,
    telemetryEvidenceCreated,
    telemetryEvidenceUpdated,
  };
}
