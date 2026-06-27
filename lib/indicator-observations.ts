// Per-source observation rollups — companies ingest telemetry from multiple
// integrations (SIEM, EDR, NGFW). Evidence rows and workspace encounter
// records are fused here for display and internal-observation totals.

import type { ClaimType, Evidence, Indicator, Integration, Source, WorkspaceObservation } from "./types";
import { indicatorValuesMatch } from "./indicator-normalize";

/** Claim types that represent direct telemetry / detection observations. */
export const TELEMETRY_CLAIM_TYPES: ReadonlySet<ClaimType> = new Set([
  "network_telemetry",
  "sigma_match",
  "yara_match",
  "tls_observation",
]);

export interface SourceObservationRow {
  /** Platform source id (e.g. src_internal_siem). */
  sourceId: string;
  sourceName: string;
  category: Source["category"];
  /** Evidence telemetry rows and/or integration encounter totals. */
  count: number;
  firstObservedAt?: string;
  lastObservedAt?: string;
  /** When the count came from a specific integration connector. */
  integrationId?: string;
  integrationLabel?: string;
}

function maxIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() >= new Date(b).getTime() ? a : b;
}

function minIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(a).getTime() <= new Date(b).getTime() ? a : b;
}

export interface IndicatorEnvironmentSeen {
  inEnvironment: boolean;
  firstSeenAt?: string;
  lastSeenAt?: string;
}

function isInternalTelemetrySource(
  sourceId: string,
  sources: Record<string, Source>
): boolean {
  return sources[sourceId]?.category === "internal";
}

/** Earliest and latest observation in the tenant environment (internal telemetry + SIEM/EDR pulls). */
export function computeIndicatorEnvironmentSeen(input: {
  indicatorId: string;
  indicator: Pick<Indicator, "type" | "value" | "internalObservation">;
  evidence: Evidence[];
  sources: Record<string, Source>;
  workspaceObservations?: WorkspaceObservation[];
  /** When set, limits workspace rows to one partner workspace (participant view). */
  workspaceId?: string;
}): IndicatorEnvironmentSeen {
  let firstSeenAt: string | undefined;
  let lastSeenAt: string | undefined;
  let hasTimestamp = false;

  const bump = (ts?: string) => {
    if (!ts || !Number.isFinite(new Date(ts).getTime())) return;
    hasTimestamp = true;
    firstSeenAt = minIso(firstSeenAt, ts);
    lastSeenAt = maxIso(lastSeenAt, ts);
  };

  for (const ev of input.evidence) {
    if (ev.subjectKind !== "indicator" || ev.subjectId !== input.indicatorId) continue;
    if (!TELEMETRY_CLAIM_TYPES.has(ev.claimType)) continue;
    if (!isInternalTelemetrySource(ev.sourceId, input.sources)) continue;
    bump(ev.observedAt);
  }

  for (const obs of input.workspaceObservations ?? []) {
    if (obs.indicatorType !== input.indicator.type) continue;
    if (!indicatorValuesMatch(obs.indicatorType, obs.indicatorValue, input.indicator.type, input.indicator.value)) {
      continue;
    }
    if (input.workspaceId && obs.workspaceId !== input.workspaceId) continue;
    if (!obs.observed) continue;
    bump(obs.firstObservedAt ?? obs.lastObservedAt);
    bump(obs.lastObservedAt);
  }

  const inEnvironment =
    hasTimestamp || input.indicator.internalObservation || (input.workspaceObservations ?? []).some(
      (o) =>
        o.indicatorType === input.indicator.type &&
        indicatorValuesMatch(o.indicatorType, o.indicatorValue, input.indicator.type, input.indicator.value) &&
        (!input.workspaceId || o.workspaceId === input.workspaceId) &&
        o.observed
    );

  return { inEnvironment, firstSeenAt, lastSeenAt };
}

function sourceMeta(
  sourceId: string,
  sources: Record<string, Source>
): Pick<SourceObservationRow, "sourceName" | "category"> {
  const src = sources[sourceId];
  return {
    sourceName: src?.name ?? sourceId,
    category: src?.category ?? "vendor",
  };
}

/** Telemetry evidence grouped by contributing source. */
export function evidenceObservationsBySource(
  indicatorId: string,
  evidence: Evidence[],
  sources: Record<string, Source>
): SourceObservationRow[] {
  const bySource = new Map<string, { count: number; firstObservedAt?: string; lastObservedAt?: string }>();

  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator" || ev.subjectId !== indicatorId) continue;
    if (!TELEMETRY_CLAIM_TYPES.has(ev.claimType)) continue;

    const row = bySource.get(ev.sourceId) ?? { count: 0, firstObservedAt: undefined, lastObservedAt: undefined };
    row.count += 1;
    row.firstObservedAt = minIso(row.firstObservedAt, ev.observedAt);
    row.lastObservedAt = maxIso(row.lastObservedAt, ev.observedAt);
    bySource.set(ev.sourceId, row);
  }

  return [...bySource.entries()]
    .map(([sourceId, agg]) => ({
      sourceId,
      ...sourceMeta(sourceId, sources),
      count: agg.count,
      firstObservedAt: agg.firstObservedAt,
      lastObservedAt: agg.lastObservedAt,
    }))
    .sort((a, b) => b.count - a.count || a.sourceName.localeCompare(b.sourceName));
}

/** Integration encounter rows for one indicator — one row per connector pull. */
export function workspaceObservationsBySource(
  indicator: Pick<Indicator, "type" | "value">,
  observations: WorkspaceObservation[],
  sources: Record<string, Source>,
  integrations: Pick<Integration, "id" | "displayName" | "kind">[],
  options?: { workspaceId?: string }
): SourceObservationRow[] {
  const integrationById = new Map(integrations.map((i) => [i.id, i]));
  const matching = observations.filter(
    (o) =>
      o.indicatorType === indicator.type &&
      indicatorValuesMatch(o.indicatorType, o.indicatorValue, indicator.type, indicator.value) &&
      (!options?.workspaceId || o.workspaceId === options.workspaceId)
  );

  return matching
    .map((o) => {
      const sourceId = o.sourceId ?? "src_unknown";
      const integration = o.integrationId
        ? integrationById.get(o.integrationId)
        : undefined;
      return {
        sourceId,
        ...sourceMeta(sourceId, sources),
        count: o.encounterCount,
        lastObservedAt: o.lastObservedAt,
        firstObservedAt: o.firstObservedAt,
        integrationId: o.integrationId,
        integrationLabel: integration?.displayName ?? o.integrationId,
      };
    })
    .filter((row) => row.count > 0 || row.lastObservedAt)
    .sort((a, b) => b.count - a.count || a.sourceName.localeCompare(b.sourceName));
}

/**
 * Merge evidence telemetry counts with integration encounter rows.
 * Distinct integrations stay separate even when they map to the same source id.
 */
export function mergeSourceObservationRows(
  evidenceRows: SourceObservationRow[],
  workspaceRows: SourceObservationRow[]
): SourceObservationRow[] {
  const key = (r: SourceObservationRow) =>
    r.integrationId ? `int:${r.integrationId}` : `src:${r.sourceId}`;

  const merged = new Map<string, SourceObservationRow>();

  for (const row of [...evidenceRows, ...workspaceRows]) {
    const k = key(row);
    const existing = merged.get(k);
    if (!existing) {
      merged.set(k, { ...row });
      continue;
    }
    merged.set(k, {
      ...existing,
      count: existing.count + row.count,
      lastObservedAt: maxIso(existing.lastObservedAt, row.lastObservedAt),
      firstObservedAt: minIso(existing.firstObservedAt, row.firstObservedAt),
    });
  }

  return [...merged.values()].sort((a, b) => {
    const byCount = b.count - a.count;
    if (byCount !== 0) return byCount;
    const aTime = a.lastObservedAt ? new Date(a.lastObservedAt).getTime() : 0;
    const bTime = b.lastObservedAt ? new Date(b.lastObservedAt).getTime() : 0;
    if (bTime !== aTime) return bTime - aTime;
    return a.sourceName.localeCompare(b.sourceName);
  });
}

export function buildIndicatorSourceObservationRollup(input: {
  indicatorId: string;
  indicator: Pick<Indicator, "type" | "value">;
  evidence: Evidence[];
  sources: Record<string, Source>;
  workspaceObservations?: WorkspaceObservation[];
  integrations?: Pick<Integration, "id" | "displayName" | "kind">[];
  workspaceId?: string;
}): SourceObservationRow[] {
  const evidenceRows = evidenceObservationsBySource(
    input.indicatorId,
    input.evidence,
    input.sources
  );
  const workspaceRows =
    input.workspaceObservations && input.integrations
      ? workspaceObservationsBySource(
          input.indicator,
          input.workspaceObservations,
          input.sources,
          input.integrations,
          { workspaceId: input.workspaceId }
        )
      : [];

  return mergeSourceObservationRows(evidenceRows, workspaceRows);
}

/** Sum of counts from internal-category sources in a rollup. */
export function internalObservationTotal(rows: SourceObservationRow[]): number {
  return rows.filter((r) => r.category === "internal").reduce((sum, r) => sum + r.count, 0);
}

export function totalObservationCount(rows: SourceObservationRow[]): number {
  return rows.reduce((sum, r) => sum + r.count, 0);
}
