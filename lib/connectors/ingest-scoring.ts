// Unified ingest scoring — any connector or entry path that lands indicators
// or evidence should reconcile tenant vs vendor signals here.
//
// Paths:
//   • NormalizedClaim ingest (feeds, MISP, vendor enrichment sync)
//   • WorkspaceObservation ingest (Splunk ES, future EDR/SIEM pulls)
//   • Analyst submit / API (via reconcile on addIndicator)
//   • Scheduled inventory sync backfills fresh IOCs on the next connector pull

import { INTEGRATION_CATALOG, sourceIdForKind } from "@/lib/integration-catalog";
import { TENANT_THREAT_CLAIMS } from "@/lib/scoring-signals";
import type { Evidence, Indicator, Source } from "@/lib/types";
import type { NormalizedClaim } from "./types";

/** Platform source ids for detection & response integrations (SIEM, EDR, …). */
export const TENANT_ENVIRONMENT_SOURCE_IDS: ReadonlySet<string> = new Set([
  "src_internal_siem",
  "src_internal_edr",
  ...INTEGRATION_CATALOG.filter((e) => e.category === "detection_response").map((e) =>
    sourceIdForKind(e.kind)
  ),
]);

export function isTenantEnvironmentSourceId(
  sourceId: string,
  sources?: Record<string, Source>
): boolean {
  if (TENANT_ENVIRONMENT_SOURCE_IDS.has(sourceId)) return true;
  const category = sources?.[sourceId]?.category;
  return category === "internal";
}

export function claimContributesTenantScoring(
  claim: Pick<NormalizedClaim, "claimType" | "signal">,
  sourceId: string,
  sources?: Record<string, Source>
): boolean {
  if (claim.signal !== "supporting") return false;
  if (TENANT_THREAT_CLAIMS.has(claim.claimType)) return true;
  return isTenantEnvironmentSourceId(sourceId, sources);
}

export function evidenceContributesTenantScoring(
  ev: Evidence,
  sources?: Record<string, Source>
): boolean {
  if (ev.signal !== "supporting") return false;
  if (TENANT_THREAT_CLAIMS.has(ev.claimType)) return true;
  return isTenantEnvironmentSourceId(ev.sourceId, sources);
}

/** Align indicator.internalObservation* with tenant telemetry evidence on record. */
export function reconcileIndicatorTenantSignals(
  indicator: Indicator,
  evidence: Evidence[],
  sources?: Record<string, Source>
): Indicator {
  const scoped = evidence.filter(
    (e) => e.subjectId === indicator.id && e.subjectKind === "indicator"
  );
  const tenantRows = scoped.filter((e) => evidenceContributesTenantScoring(e, sources));
  if (tenantRows.length === 0) return indicator;

  const count = Math.max(
    indicator.internalObservationCount ?? 0,
    tenantRows.length
  );

  if (indicator.internalObservation && indicator.internalObservationCount === count) {
    return indicator;
  }

  return {
    ...indicator,
    internalObservation: true,
    internalObservationCount: count,
  };
}

/** Patch indicators touched by a claim ingest batch. */
export function reconcileIndicatorsAfterClaimIngest(input: {
  indicators: Indicator[];
  evidence: Evidence[];
  evidenceCreated: Evidence[];
  sources?: Record<string, Source>;
}): { indicators: Indicator[]; indicatorsReconciled: number } {
  const touchedIds = new Set(input.evidenceCreated.map((e) => e.subjectId));
  if (touchedIds.size === 0) {
    return { indicators: input.indicators, indicatorsReconciled: 0 };
  }

  let indicatorsReconciled = 0;
  const indicators = input.indicators.map((ind) => {
    if (!touchedIds.has(ind.id)) return ind;
    const reconciled = reconcileIndicatorTenantSignals(ind, input.evidence, input.sources);
    if (reconciled !== ind) indicatorsReconciled += 1;
    return reconciled;
  });

  return { indicators, indicatorsReconciled };
}
