// Splunk Enterprise Security — D&R adapter with partner-workspace observation
// pull and HEC indicator push.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedWorkspaceObservation,
  PushCommand,
  PushResult,
} from "./types";
import { AdapterError } from "./types";
import {
  extractSplunkIoc,
  mapSplunkDispositionOutcome,
  mapSplunkIndicatorType,
  parseSplunkCount,
} from "./workspace-observation-map";
import { REF } from "../reference-iocs";

interface SplunkConfig {
  searchApiUrl?: string;
  searchToken?: string;
  searchQuery?: string;
  hecUrl?: string;
  hecToken?: string;
  /** Splunk index for indicator block events — defaults to threat_intel. */
  hecIndex?: string;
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
      {
        key: "hecUrl",
        label: "HEC URL",
        kind: "text",
        optional: true,
        helper: "Splunk HTTP Event Collector URL for pushing block decisions.",
      },
      {
        key: "hecToken",
        label: "HEC token",
        kind: "secret",
        optional: true,
        helper: "Token with access to the indicator block index.",
      },
      {
        key: "hecIndex",
        label: "HEC index",
        kind: "text",
        optional: true,
        helper: "Optional. Defaults to threat_intel.",
      },
    ],
  },

  async push(ctx: AdapterContext, command: PushCommand): Promise<PushResult> {
    const cfg = ctx.config as SplunkConfig;
    if (!cfg.hecUrl?.trim() || !cfg.hecToken?.trim()) {
      return fixturePushResult(command);
    }

    if (command.action === "clear") {
      return {
        outcome: "accepted",
        vendorRecordId: command.priorVendorRecordId ?? command.indicatorValue,
      };
    }

    const hecUrl = cfg.hecUrl.replace(/\/$/, "");
    const index = cfg.hecIndex?.trim() || "threat_intel";
    const payload = {
      time: Math.floor(Date.now() / 1000),
      host: "threatgrid",
      source: "threatgrid:indicator-push",
      sourcetype: "threatgrid:indicator_block:v1",
      index,
      event: {
        indicator_type: command.indicatorType,
        indicator_value: command.indicatorValue,
        action: command.action,
        verdict_score: command.verdictScore,
        tenant_id: ctx.tenantId,
      },
    };

    const res = await fetch(hecUrl, {
      method: "POST",
      headers: {
        Authorization: `Splunk ${cfg.hecToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "Splunk HEC rejected the token");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "Splunk HEC rate limited", retry);
    }
    if (!res.ok) {
      throw new AdapterError("transient", `Splunk HEC returned ${res.status}`);
    }

    return {
      outcome: "accepted",
      vendorRecordId: `${command.indicatorType}:${command.indicatorValue}`,
    };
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

function buildDefaultSplQuery(
  inventory: Array<{ type: string; value: string }>,
  lastPullAt?: string
): string {
  const values = inventory.slice(0, 50).map((i) => i.value.replace(/"/g, '\\"'));
  const valueClause =
    values.length > 0
      ? `(${values.map((v) => `indicator="${v}" OR src_ip="${v}" OR dest_ip="${v}" OR url="${v}" OR domain="${v}"`).join(" OR ")})`
      : "true";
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

function fixturePushResult(command: PushCommand): PushResult {
  return {
    outcome: "accepted",
    vendorRecordId: `splunk:fixture:${command.indicatorValue}`,
  };
}
