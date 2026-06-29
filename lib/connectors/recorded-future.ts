// Recorded Future adapter — pulls the tenant's risk list (default list) and
// fans each entity into a NormalizedClaim. RF uses a single API token header
// (X-RFToken). Risk scores are 0..99; we map ≥65 to supporting signal.
//
// API docs: https://api.recordedfuture.com/

import { REF } from "../reference-iocs";
import type { IndicatorType } from "../types";
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

const RF_BASE = "https://api.recordedfuture.com/v2";

interface RecordedFutureConfig {
  apiToken?: string;
  list?: string;
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
}

interface RFRiskListResponse {
  data: {
    results: RFEntity[];
  };
}

interface RFEntity {
  entity: {
    id: string;
    name: string;
    type: "IpAddress" | "InternetDomainName" | "URL" | "Hash" | "EmailAddress";
  };
  risk: {
    score: number;
    criticality: number;
    criticalityLabel: string;
    rules?: number;
  };
  timestamps?: {
    lastSeen?: string;
  };
  evidenceDetails?: Array<{ summary: string }>;
}

interface RFLookupResponse {
  data?: RFEntity;
}

const RF_TYPE_MAP: Partial<Record<RFEntity["entity"]["type"], NormalizedClaim["indicatorType"]>> = {
  IpAddress: "ip",
  InternetDomainName: "domain",
  URL: "url",
  Hash: "hash_sha256",
};

const RF_LOOKUP_SEGMENT: Partial<Record<IndicatorType, string>> = {
  ip: "ip",
  domain: "domain",
  url: "url",
  hash_sha256: "hash",
  hash_md5: "hash",
};

export const recordedFutureAdapter: Adapter = {
  descriptor: {
    kind: "recorded_future",
    vendor: "Recorded Future",
    displayName: "Recorded Future",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "apiToken",
        label: "API token",
        kind: "secret",
        helper: "Recorded Future API token from the Integrations portal.",
      },
      {
        key: "list",
        label: "Risk list",
        kind: "text",
        helper: "Optional list name (default: default).",
        optional: true,
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as RecordedFutureConfig;
    if (!config.apiToken) {
      return fixtureResult();
    }

    if (config.enrichmentMode === "lookup" && config.lookupValue && config.lookupType) {
      return pullEntityLookup(config, ctx);
    }

    return pullRiskList(config, ctx);
  },
};

async function pullEntityLookup(
  config: RecordedFutureConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const segment = RF_LOOKUP_SEGMENT[config.lookupType!];
  if (!segment) {
    return { claims: [], newestObservedAt: undefined };
  }

  const http = ctx.fetch ?? fetch;
  const value = config.lookupValue!.trim();
  const params = new URLSearchParams();
  params.set("fields", "entity,risk,timestamps");

  const res = await http(
    `${RF_BASE}/${segment}/${encodeURIComponent(value)}?${params}`,
    {
      headers: {
        "X-RFToken": config.apiToken!,
        accept: "application/json",
      },
      signal: ctx.signal,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "Recorded Future rejected the API token");
  }
  if (res.status === 404) {
    return { claims: [], newestObservedAt: undefined };
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Recorded Future rate limit hit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `Recorded Future returned ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `Recorded Future returned ${res.status}`);
  }

  const body = (await res.json()) as RFLookupResponse;
  if (!body.data?.risk) {
    return { claims: [], newestObservedAt: undefined };
  }

  const claim = claimFromRfEntity(body.data, config.lookupType!);
  if (!claim) {
    return { claims: [], newestObservedAt: undefined };
  }

  return {
    claims: [claim],
    newestObservedAt: claim.observedAt,
  };
}

async function pullRiskList(
  config: RecordedFutureConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const list = config.list?.trim() || "default";
  const params = new URLSearchParams();
  params.set("list", list);
  params.set("limit", "200");
  if (ctx.lastPullAt) {
    params.set("since", ctx.lastPullAt);
  }

  const res = await http(`${RF_BASE}/risklist?${params}`, {
    headers: {
      "X-RFToken": config.apiToken!,
      accept: "application/json",
    },
    signal: ctx.signal,
  });

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "Recorded Future rejected the API token");
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Recorded Future rate limit hit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `Recorded Future returned ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `Recorded Future returned ${res.status}`);
  }

  const body = (await res.json()) as RFRiskListResponse;
  const claims: NormalizedClaim[] = [];
  let newest = 0;

  for (const row of body.data?.results ?? []) {
    const indicatorType = mapEntityType(row);
    if (!indicatorType) continue;

    const observedAt = row.timestamps?.lastSeen ?? new Date().toISOString();
    if (ctx.lastPullAt && new Date(observedAt).getTime() <= new Date(ctx.lastPullAt).getTime()) {
      continue;
    }

    const claim = claimFromRfEntity(row, indicatorType);
    if (!claim) continue;
    const t = new Date(claim.observedAt).getTime();
    if (t > newest) newest = t;
    claims.push(claim);
  }

  return {
    claims,
    newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
  };
}

function claimFromRfEntity(
  row: RFEntity,
  indicatorType: IndicatorType
): NormalizedClaim | null {
  const score = row.risk?.score;
  if (score == null) return null;

  const observedAt = row.timestamps?.lastSeen ?? new Date().toISOString();
  const summary =
    row.evidenceDetails?.[0]?.summary ??
    `Recorded Future: risk ${score} (${row.risk.criticalityLabel})`;

  return {
    externalId: `recordedfuture:${row.entity.id}`,
    indicatorType,
    indicatorValue: row.entity.name,
    claimType: "reputation_assertion",
    claimSummary: summary,
    sourceConfidence: Math.max(0, Math.min(1, score / 99)),
    observedAt,
    assertedAt: observedAt,
    signal: score >= 65 ? "supporting" : score >= 25 ? "neutral" : "contradicting",
    hints: {
      tags: [`rf:${row.risk.criticalityLabel.toLowerCase().replace(/\s+/g, "-")}`],
    },
  };
}

function mapEntityType(row: RFEntity): NormalizedClaim["indicatorType"] | null {
  if (row.entity.type === "Hash") {
    const name = row.entity.name.trim();
    if (/^[a-fA-F0-9]{32}$/.test(name)) return "hash_md5";
    if (/^[a-fA-F0-9]{64}$/.test(name)) return "hash_sha256";
    return "hash_sha256";
  }
  return RF_TYPE_MAP[row.entity.type] ?? null;
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "recordedfuture:fixture:ip",
        indicatorType: "ip",
        indicatorValue: REF.voltStaging,
        claimType: "reputation_assertion",
        claimSummary: "Recorded Future: risk 88 (Very Critical) — C2 infrastructure",
        sourceConfidence: 0.88,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["rf:very-critical", "c2"] },
      },
      {
        externalId: "recordedfuture:fixture:domain",
        indicatorType: "domain",
        indicatorValue: REF.nobeliumPhishDomain,
        claimType: "reputation_assertion",
        claimSummary: "Recorded Future: risk 71 (Critical) — phishing infrastructure",
        sourceConfidence: 0.71,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["rf:critical"] },
      },
    ],
    newestObservedAt: now,
  };
}
