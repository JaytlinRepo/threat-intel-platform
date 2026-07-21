// Splunk Enterprise Security — D&R adapter with partner-workspace observation
// pull. Maps Splunk search result columns (indicator, count, _time, action)
// into NormalizedWorkspaceObservation rows for consortium hub rollups.
//
// Pull: POST /services/search/jobs/export (or fixture when unconfigured).
// Push: deferred — outbound block-list push uses HEC in production.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedWorkspaceObservation,
} from "./types";
import { AdapterError } from "./types";
import {
  extractSplunkIoc,
  mapSplunkDispositionOutcome,
  mapSplunkIndicatorType,
  parseSplunkCount,
} from "./workspace-observation-map";
import { SIEM_INVENTORY_QUERY_LIMIT } from "./siem-query-limits";
import { REF } from "../reference-iocs";

interface SplunkConfig {
  searchApiUrl?: string;
  searchToken?: string;
  /** Saved search name or SPL — production uses a scheduled notable search. */
  searchQuery?: string;
}

interface SplunkSearchRow {
  indicator?: string;
  indicator_type?: string;
  ioc?: string;
  ioc_type?: string;
  src_ip?: string;
  dest_ip?: string;
  domain?: string;
  url?: string;
  file_hash?: string;
  sha256?: string;
  count?: string;
  _time?: string;
  first_time?: string;
  action?: string;
  disposition?: string;
  status?: string;
  failure_reason?: string;
}

interface SplunkSearchResponse {
  results?: SplunkSearchRow[];
}

export const splunkEsAdapter: Adapter = {
  descriptor: {
    kind: "splunk_es",
    vendor: "Splunk",
    displayName: "Splunk Enterprise Security",
    pullOutput: "workspace_observations",
    defaultPollIntervalMinutes: 5,
    authFields: [
      {
        key: "searchApiUrl",
        label: "Search API URL",
        kind: "text",
        helper: "Splunk management port, e.g. https://splunk.partner.example:8089",
      },
      {
        key: "searchToken",
        label: "Search API token",
        kind: "secret",
        helper: "Bearer token with search read access in this partner's Splunk.",
      },
      {
        key: "searchQuery",
        label: "Saved search / SPL",
        kind: "text",
        optional: true,
        helper: "Optional. Defaults to a 24h IOC encounter stats search.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const workspaceId = ctx.workspaceId ?? (ctx.config.workspaceId as string | undefined);
    if (!workspaceId) {
      throw new AdapterError(
        "permanent",
        "Splunk observation pull requires a partner workspaceId on the integration."
      );
    }

    const cfg = ctx.config as SplunkConfig;
    if (!cfg.searchApiUrl || !cfg.searchToken) {
      return fixtureResult(workspaceId, ctx.inventoryIndicators ?? []);
    }

    const rows = await fetchSearchRows(cfg, ctx);
    const observations = rows
      .map((row) => normalizeSplunkRow(row, workspaceId, ctx.lastPullAt))
      .filter((o): o is NormalizedWorkspaceObservation => o !== null);

    const newest = observations
      .map((o) => o.lastObservedAt)
      .filter(Boolean)
      .sort()
      .pop();

    return {
      claims: [],
      workspaceObservations: observations,
      newestObservedAt: newest,
    };
  },
};

async function fetchSearchRows(
  cfg: SplunkConfig,
  ctx: AdapterContext
): Promise<SplunkSearchRow[]> {
  // Empty inventory + no admin-owned custom search would otherwise search the
  // whole notable index (`valueClause = "true"`). Skip the billable call.
  if (!cfg.searchQuery) {
    const inventoryValues = (ctx.inventoryIndicators ?? []).slice(0, SIEM_INVENTORY_QUERY_LIMIT);
    if (inventoryValues.length === 0) return [];
  }

  const base = cfg.searchApiUrl!.replace(/\/$/, "");
  const query =
    cfg.searchQuery ??
    buildDefaultSplQuery(ctx.inventoryIndicators ?? [], ctx.lastPullAt);

  const res = await fetch(`${base}/services/search/jobs/export`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${cfg.searchToken}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      search: query,
      output_mode: "json",
    }),
    signal: ctx.signal,
  });

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", `Splunk auth failed (${res.status}).`);
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Splunk rate limited.", retry);
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Splunk search failed (${res.status}).`);
  }

  const body = (await res.json()) as SplunkSearchResponse;
  return body.results ?? [];
}

/** Exported for unit tests — default SPL when no admin custom searchQuery. */
export function buildDefaultSplQuery(
  inventory: Array<{ type: string; value: string }>,
  lastPullAt?: string
): string {
  const values = inventory
    .slice(0, SIEM_INVENTORY_QUERY_LIMIT)
    .map((i) => i.value.replace(/"/g, '\\"'));
  // Never emit `true` — callers must short-circuit empty inventory before pull.
  // Defensive never-match if reached without values.
  const valueClause =
    values.length > 0
      ? `(${values.map((v) => `indicator="${v}" OR src_ip="${v}" OR dest_ip="${v}" OR url="${v}" OR domain="${v}"`).join(" OR ")})`
      : '(indicator="__siem_inventory_empty__")';
  const since = lastPullAt ? `_time>=${Math.floor(new Date(lastPullAt).getTime() / 1000)}` : "_time>=-24h";
  return `search index=notable ${since} ${valueClause} | stats count as count earliest(_time) as first_time latest(_time) as _time latest(action) as action by indicator indicator_type`;
}

export function normalizeSplunkRow(
  row: SplunkSearchRow,
  workspaceId: string,
  lastPullAt?: string
): NormalizedWorkspaceObservation | null {
  const stringRow: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v !== undefined && v !== null) stringRow[k] = String(v);
  }

  const ioc = extractSplunkIoc(stringRow);
  if (!ioc) return null;

  const indicatorType = mapSplunkIndicatorType(ioc.nativeType, ioc.value);
  const encounterCount = parseSplunkCount(row.count);
  const lastObservedAt = row._time
    ? new Date(row._time).toISOString()
    : undefined;
  const firstObservedAt = row.first_time
    ? new Date(row.first_time).toISOString()
    : lastObservedAt;

  if (lastPullAt && lastObservedAt && new Date(lastObservedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const dispositionOutcome = mapSplunkDispositionOutcome(
    row.action ?? row.disposition ?? row.status
  );
  const observed = encounterCount > 0 || dispositionOutcome !== "no_encounter";

  const day = lastObservedAt?.slice(0, 10) ?? "nodate";
  const externalId = `splunk:${workspaceId}:${indicatorType}:${ioc.value}:${day}`;

  return {
    externalId,
    workspaceId,
    indicatorType,
    indicatorValue: ioc.value,
    observed,
    encounterCount,
    firstObservedAt,
    lastObservedAt,
    dispositionOutcome,
    nativeBypassCause: row.failure_reason,
  };
}

function fixtureResult(
  workspaceId: string,
  inventory: Array<{ type: string; value: string }>
): AdapterResult {
  const hasApt29 = inventory.some((i) => i.value === REF.apt29C2);
  const rows: SplunkSearchRow[] = hasApt29
    ? [
        {
          indicator: REF.apt29C2,
          indicator_type: "ip",
          count: "14",
          _time: new Date().toISOString(),
          action: "blocked",
        },
        {
          indicator: REF.nobeliumPhishDomain,
          indicator_type: "domain",
          count: "2",
          _time: new Date(Date.now() - 3600000).toISOString(),
          action: "bypassed",
          failure_reason: "policy_override",
        },
      ]
    : [
        {
          src_ip: "203.0.113.50",
          count: "3",
          _time: new Date().toISOString(),
          action: "blocked",
        },
      ];

  const observations = rows
    .map((r) => normalizeSplunkRow(r, workspaceId))
    .filter((o): o is NormalizedWorkspaceObservation => o !== null);

  return {
    claims: [],
    workspaceObservations: observations,
    newestObservedAt: observations[0]?.lastObservedAt,
  };
}
