// Recorded Future adapter — pulls the tenant's risk list (default list) and
// fans each entity into a NormalizedClaim. RF uses a single API token header
// (X-RFToken). Risk scores are 0..99; we map ≥65 to supporting signal.
//
// API docs: https://api.recordedfuture.com/
//
import { REF } from "../reference-iocs";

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
  /** Risk list id — defaults to the platform's standard list. */
  list?: string;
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

const RF_TYPE_MAP: Partial<Record<RFEntity["entity"]["type"], NormalizedClaim["indicatorType"]>> = {
  IpAddress: "ip",
  InternetDomainName: "domain",
  URL: "url",
  Hash: "hash_sha256",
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
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as RecordedFutureConfig;
    if (!config.apiToken) {
      return fixtureResult();
    }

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
        "X-RFToken": config.apiToken,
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

      const score = row.risk.score;
      const t = new Date(observedAt).getTime();
      if (t > newest) newest = t;

      const summary =
        row.evidenceDetails?.[0]?.summary ??
        `Recorded Future: risk ${score} (${row.risk.criticalityLabel})`;

      claims.push({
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
      });
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
    };
  },
};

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
