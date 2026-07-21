// Microsoft Sentinel — D&R adapter pulling IOC encounter telemetry via Log
// Analytics (same Azure OAuth pattern as Defender XDR).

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
import type { IndicatorType } from "../types";

const LOGIN_BASE = "https://login.microsoftonline.com";
const LOG_ANALYTICS_BASE = "https://api.loganalytics.io/v1";

interface SentinelConfig {
  tenantId?: string;
  clientId?: string;
  clientSecret?: string;
  /** Log Analytics workspace ID (Sentinel workspace). */
  workspaceId?: string;
}

interface LogAnalyticsTable {
  name?: string;
  columns?: Array<{ name?: string; type?: string }>;
  rows?: unknown[][];
}

interface LogAnalyticsResponse {
  tables?: LogAnalyticsTable[];
}

export const microsoftSentinelAdapter: Adapter = {
  descriptor: {
    kind: "microsoft_sentinel",
    vendor: "Microsoft",
    displayName: "Microsoft Sentinel",
    pullOutput: "workspace_observations",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "tenantId",
        label: "Azure AD tenant ID",
        kind: "text",
      },
      {
        key: "clientId",
        label: "App registration client ID",
        kind: "text",
        helper: "Requires Log Analytics API (Data.Read) on the Sentinel workspace.",
      },
      {
        key: "clientSecret",
        label: "Client secret",
        kind: "secret",
      },
      {
        key: "workspaceId",
        label: "Log Analytics workspace ID",
        kind: "text",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const workspaceId = ctx.workspaceId ?? (ctx.config.workspaceId as string | undefined);
    if (!workspaceId) {
      throw new AdapterError(
        "permanent",
        "Sentinel observation pull requires workspaceId on the integration."
      );
    }

    const cfg = ctx.config as SentinelConfig;
    if (!cfg.tenantId || !cfg.clientId || !cfg.clientSecret || !cfg.workspaceId) {
      return fixtureResult(workspaceId, ctx.inventoryIndicators ?? []);
    }

    // Empty inventory would query all ThreatIntelligenceIndicator rows in the
    // time window — skip the billable Log Analytics call.
    const inventoryValues = (ctx.inventoryIndicators ?? []).slice(0, SIEM_INVENTORY_QUERY_LIMIT);
    if (inventoryValues.length === 0) {
      return { claims: [], workspaceObservations: [] };
    }

    const token = await exchangeToken(cfg, ctx.signal);
    const rows = await queryThreatIntelTable(cfg, token, ctx);
    const observations = rows
      .map((row) => normalizeSentinelRow(row, workspaceId, ctx.lastPullAt))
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

async function exchangeToken(
  cfg: SentinelConfig,
  signal: AbortSignal | undefined
): Promise<string> {
  const res = await fetch(`${LOGIN_BASE}/${cfg.tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: cfg.clientId!,
      client_secret: cfg.clientSecret!,
      scope: "https://api.loganalytics.io/.default",
    }).toString(),
    signal,
  });
  if (res.status === 401 || res.status === 400) {
    throw new AdapterError("auth", "Azure AD rejected Sentinel credentials");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Azure AD token endpoint ${res.status}`);
  }
  const { access_token } = (await res.json()) as { access_token: string };
  return access_token;
}

async function queryThreatIntelTable(
  cfg: SentinelConfig,
  token: string,
  ctx: AdapterContext
): Promise<Record<string, string>[]> {
  const query = buildKql(ctx.inventoryIndicators ?? [], ctx.lastPullAt);
  const res = await fetch(
    `${LOG_ANALYTICS_BASE}/workspaces/${cfg.workspaceId}/query`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ query }),
      signal: ctx.signal,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", `Log Analytics auth failed (${res.status}).`);
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Log Analytics rate limited.", retry);
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Log Analytics query ${res.status}`);
  }

  const body = (await res.json()) as LogAnalyticsResponse;
  const table = body.tables?.[0];
  if (!table?.columns || !table.rows) return [];

  const colNames = table.columns.map((c) => c.name ?? "");
  return table.rows.map((row) => {
    const record: Record<string, string> = {};
    row.forEach((cell, i) => {
      if (cell !== null && cell !== undefined) {
        record[colNames[i] ?? `col${i}`] = String(cell);
      }
    });
    return record;
  });
}

/** Exported for unit tests — KQL scoped to inventory IOC values. */
export function buildKql(
  inventory: Array<{ type: IndicatorType; value: string }>,
  lastPullAt?: string
): string {
  const values = inventory
    .slice(0, SIEM_INVENTORY_QUERY_LIMIT)
    .map((i) => i.value.replace(/"/g, '\\"'));
  // Never omit the Indicator filter — empty inventory is short-circuited in pull.
  // Defensive never-match if reached without values.
  const valueClause =
    values.length > 0
      ? `| where Indicator in (${values.map((v) => `"${v}"`).join(", ")})`
      : `| where false`;
  const since = lastPullAt
    ? `| where TimeGenerated >= datetime(${lastPullAt})`
    : "| where TimeGenerated >= ago(24h)";
  return `ThreatIntelligenceIndicator
${since}
${valueClause}
| summarize count() as count, min(TimeGenerated) as first_time, max(TimeGenerated) as _time by Indicator, IndicatorType
| take 200`;
}

export function normalizeSentinelRow(
  row: Record<string, string>,
  workspaceId: string,
  lastPullAt?: string
): NormalizedWorkspaceObservation | null {
  const stringRow: Record<string, string> = {
    indicator: row.Indicator ?? row.indicator ?? "",
    indicator_type: row.IndicatorType ?? row.indicator_type ?? "",
    count: row.count ?? "1",
    _time: row._time ?? new Date().toISOString(),
    first_time: row.first_time ?? row._time,
    action: row.action ?? "observed",
  };

  const ioc = extractSplunkIoc(stringRow);
  if (!ioc) return null;

  const indicatorType = mapSplunkIndicatorType(ioc.nativeType, ioc.value);
  if (!indicatorType) return null;

  const count = parseSplunkCount(stringRow.count);
  const observed = count > 0;
  const lastObservedAt = stringRow._time || new Date().toISOString();
  const firstObservedAt = stringRow.first_time
    ? new Date(stringRow.first_time).toISOString()
    : lastObservedAt;
  if (lastPullAt && new Date(lastObservedAt).getTime() < new Date(lastPullAt).getTime()) {
    return null;
  }

  const externalId = `sentinel:${workspaceId}:${indicatorType}:${ioc.value}:${lastObservedAt.slice(0, 10)}`;

  return {
    externalId,
    workspaceId,
    indicatorType,
    indicatorValue: ioc.value,
    observed,
    encounterCount: count,
    firstObservedAt,
    lastObservedAt,
    dispositionOutcome: mapSplunkDispositionOutcome(stringRow.action),
  };
}

function fixtureResult(
  workspaceId: string,
  inventory: Array<{ type: IndicatorType; value: string }>
): AdapterResult {
  const targets =
    inventory.length > 0
      ? inventory
      : [
          { type: "ip" as const, value: REF.apt29C2 },
          { type: "domain" as const, value: REF.nobeliumPhishDomain },
        ];

  const now = new Date().toISOString();
  const firstSeen = new Date(Date.now() - 14 * 86400000).toISOString();
  const workspaceObservations: NormalizedWorkspaceObservation[] = targets.map((t, i) => ({
    externalId: `sentinel_fixture:${workspaceId}:${t.type}:${t.value}`,
    workspaceId,
    indicatorType: t.type,
    indicatorValue: t.value,
    observed: i === 0,
    encounterCount: i === 0 ? 3 : 0,
    firstObservedAt: i === 0 ? firstSeen : undefined,
    lastObservedAt: now,
    dispositionOutcome: i === 0 ? "blocked" : undefined,
  }));

  return { claims: [], workspaceObservations, newestObservedAt: now };
}
