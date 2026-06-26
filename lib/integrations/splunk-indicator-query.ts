import { splunkFixtureSearchResult } from "@/lib/integrations/splunk-query-fixtures";
import { normalizeSplunkRow } from "@/lib/connectors/splunk-es";
import { AdapterError } from "@/lib/connectors/types";
import { mapSplunkDispositionOutcome } from "@/lib/connectors/workspace-observation-map";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import type { DispositionOutcome, IndicatorType } from "@/lib/types";

export const SPLUNK_QUERY_MAX_ROWS = 50;

export interface SplunkIndicatorQueryInput {
  type: IndicatorType;
  value: string;
}

export interface SplunkSearchResult {
  ok: boolean;
  message?: string;
  splQuery: string;
  rows: Array<Record<string, string>>;
  rowCount: number;
  truncated?: boolean;
  encounterCount?: number;
  lastObservedAt?: string;
  dispositionOutcome?: DispositionOutcome;
  splunkWebUrl?: string;
  fixture?: boolean;
}

interface SplunkQueryConfig {
  searchApiUrl?: string;
  searchToken?: string;
  searchQuery?: string;
}

const PREFERRED_RESULT_COLUMNS = [
  "_time",
  "indicator",
  "src_ip",
  "dest_ip",
  "domain",
  "url",
  "action",
  "disposition",
  "count",
  "status",
  "host",
  "sourcetype",
] as const;

/** SPL to look up one IOC in notables over the last 30 days. */
export function buildIndicatorSplQuery(indicator: SplunkIndicatorQueryInput): string {
  const v = normalizeIndicatorValue(indicator.type, indicator.value).replace(/"/g, '\\"');
  const fieldClauses: string[] = [`indicator="${v}"`];

  switch (indicator.type) {
    case "ip":
      fieldClauses.push(`src_ip="${v}"`, `dest_ip="${v}"`);
      break;
    case "domain":
      fieldClauses.push(`domain="${v}"`);
      break;
    case "url":
      fieldClauses.push(`url="${v}"`);
      break;
    case "hash_sha256":
    case "hash_md5":
      fieldClauses.push(`file_hash="${v}"`, `sha256="${v}"`);
      break;
    case "email":
      fieldClauses.push(`src_user="${v}"`, `recipient="${v}"`);
      break;
    default:
      break;
  }

  return `search index=notable earliest=-30d@d latest=now (${fieldClauses.join(" OR ")}) | stats count as count latest(_time) as _time latest(action) as action latest(disposition) as disposition by indicator`;
}

/** Pick human-readable columns for an arbitrary Splunk result set. */
export function splunkResultColumns(
  rows: Array<Record<string, string>>,
  maxColumns = 6
): string[] {
  if (rows.length === 0) return [];
  const keys = new Set<string>();
  for (const row of rows.slice(0, 8)) {
    for (const key of Object.keys(row)) {
      if (!key.startsWith("_")) keys.add(key);
    }
  }
  for (const row of rows.slice(0, 8)) {
    if (row._time) keys.add("_time");
  }
  const preferred = PREFERRED_RESULT_COLUMNS.filter((k) => keys.has(k));
  const preferredKeys = new Set<string>(preferred);
  const rest = [...keys].filter((k) => !preferredKeys.has(k)).sort();
  return [...preferred, ...rest].slice(0, maxColumns);
}

/** Derive Splunk web search URL from the management API base (8089 → 8000). */
export function splunkWebSearchUrl(searchApiUrl: string, spl: string): string {
  const base = searchApiUrl.replace(/\/$/, "");
  const webBase = base.replace(/:8089(?=\/|$)/, ":8000");
  return `${webBase}/en-US/app/search/search?q=${encodeURIComponent(spl)}`;
}

function normalizeSplunkRows(
  raw: Array<Record<string, string | undefined>>
): Array<Record<string, string>> {
  return raw.map((row) => {
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(row)) {
      if (value !== undefined && value !== null) out[key] = String(value);
    }
    return out;
  });
}

function summarizeIndicatorRows(
  rows: Array<Record<string, string>>,
  workspaceId: string
): Pick<SplunkSearchResult, "encounterCount" | "lastObservedAt" | "dispositionOutcome" | "message"> {
  const row = rows[0];
  if (!row) {
    return {
      message: "No results.",
      encounterCount: 0,
      dispositionOutcome: "no_encounter",
    };
  }

  const observation = normalizeSplunkRow(row, workspaceId);
  const dispositionOutcome =
    observation?.dispositionOutcome ??
    mapSplunkDispositionOutcome(row.action ?? row.disposition);

  const encounterCount = observation?.encounterCount ?? rows.length;
  return {
    message:
      encounterCount > 0
        ? `${encounterCount} result${encounterCount === 1 ? "" : "s"}`
        : "No results.",
    encounterCount,
    lastObservedAt: observation?.lastObservedAt ?? row._time,
    dispositionOutcome: dispositionOutcome ?? "no_encounter",
  };
}

export function splunkCredentialsConfigured(config: SplunkQueryConfig): boolean {
  return Boolean(config.searchApiUrl?.trim() && config.searchToken?.trim());
}

/** Run arbitrary SPL against Splunk Search API and return tabular rows. */
export async function executeSplunkSearch(
  config: SplunkQueryConfig,
  splQuery: string,
  opts: {
    signal?: AbortSignal;
    workspaceId?: string;
    fixtureIndicator?: SplunkIndicatorQueryInput;
    maxRows?: number;
  } = {}
): Promise<SplunkSearchResult> {
  const trimmed = splQuery.trim();
  if (!trimmed) {
    throw new AdapterError("permanent", "SPL query is required.");
  }

  const maxRows = opts.maxRows ?? SPLUNK_QUERY_MAX_ROWS;

  if (!splunkCredentialsConfigured(config)) {
    return fixtureSplunkSearch(trimmed, opts.fixtureIndicator, maxRows);
  }

  try {
    const base = config.searchApiUrl!.replace(/\/$/, "");
    const res = await fetch(`${base}/services/search/jobs/export`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.searchToken}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        search: trimmed,
        output_mode: "json",
      }),
      signal: opts.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "Splunk rejected the search API token.");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "Splunk rate limited.", retry);
    }
    if (!res.ok) {
      throw new AdapterError("transient", `Splunk search failed (${res.status}).`);
    }

    const body = (await res.json()) as {
      results?: Array<Record<string, string | undefined>>;
    };
    const allRows = normalizeSplunkRows(body.results ?? []);
    const truncated = allRows.length > maxRows;
    const rows = allRows.slice(0, maxRows);
    const workspaceId = opts.workspaceId ?? "adhoc";
    const summary = opts.fixtureIndicator
      ? summarizeIndicatorRows(rows, workspaceId)
      : {
          message:
            rows.length > 0
              ? `${allRows.length} result${allRows.length === 1 ? "" : "s"}`
              : "No results.",
        };

    return {
      ok: true,
      splQuery: trimmed,
      rows,
      rowCount: allRows.length,
      truncated,
      splunkWebUrl: splunkWebSearchUrl(config.searchApiUrl!, trimmed),
      ...summary,
    };
  } catch {
    const fixture = fixtureSplunkSearch(trimmed, opts.fixtureIndicator, maxRows);
    return {
      ...fixture,
      message: `${fixture.message} (live Splunk unavailable)`,
    };
  }
}

export async function querySplunkForIndicator(
  config: SplunkQueryConfig,
  indicator: SplunkIndicatorQueryInput,
  opts: {
    workspaceId?: string;
    signal?: AbortSignal;
    splQuery?: string;
    maxRows?: number;
  } = {}
): Promise<SplunkSearchResult> {
  const splQuery =
    opts.splQuery?.trim() || config.searchQuery?.trim() || buildIndicatorSplQuery(indicator);
  return executeSplunkSearch(config, splQuery, {
    signal: opts.signal,
    workspaceId: opts.workspaceId,
    fixtureIndicator: indicator,
    maxRows: opts.maxRows,
  });
}

function fixtureSplunkSearch(
  splQuery: string,
  indicator: SplunkIndicatorQueryInput | undefined,
  maxRows: number
): SplunkSearchResult {
  return splunkFixtureSearchResult({
    splQuery,
    indicator,
    maxRows,
  });
}
