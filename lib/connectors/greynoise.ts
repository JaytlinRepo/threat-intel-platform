// GreyNoise adapter — Community API v3 by default (free tier: ~50 lookups/week
// with a community account). Optional Enterprise v2 noise/context when
// config.apiTier === "enterprise".
//
// Community API: GET https://api.greynoise.io/v3/community/{ip}
// Header: key: {apiKey}  (optional without auth — 10/day unauthenticated)
// Docs: https://docs.greynoise.io/docs/using-the-greynoise-community-api
//
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";
import { createVendorCacheStatusTracker, withVendorEnrichmentCache } from "../enrichment/cache";

const GREYNOISE_BASE = "https://api.greynoise.io";
const QUOTA_HEADER = "x-quota-used-pct";

interface GreyNoiseConfig {
  apiKey?: string;
  watchlistIps?: string[];
  /** community (default) | enterprise */
  apiTier?: "community" | "enterprise";
  /** On-demand enrichment without a key — Community API allows ~10/day unauthenticated. */
  allowUnauthenticated?: boolean;
}

/** Community API v3 response — https://docs.greynoise.io/docs/using-the-greynoise-community-api */
interface GreyNoiseCommunityResponse {
  ip: string;
  noise?: boolean;
  riot?: boolean;
  classification?: "benign" | "unknown" | "malicious";
  name?: string;
  link?: string;
  last_seen?: string;
  message?: string;
}

/** Enterprise v2 noise/context response (legacy paid tier). */
interface GreyNoiseContextResponse {
  ip: string;
  seen: boolean;
  classification?: "benign" | "unknown" | "malicious";
  first_seen?: string;
  last_seen?: string;
  actor?: string;
  tags?: string[];
  metadata?: { category?: string };
}

export const greynoiseAdapter: Adapter = {
  descriptor: {
    kind: "greynoise",
    vendor: "GreyNoise Intelligence",
    displayName: "GreyNoise",
    defaultPollIntervalMinutes: 30,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper:
          "Free Community API key from greynoise.io/account (~50 IP lookups/week). Enterprise keys can set apiTier=enterprise for v2 noise/context.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as GreyNoiseConfig;
    const ips = resolvePullTargets(config, ctx);

    if (!config.apiKey?.trim()) {
      if (config.allowUnauthenticated && ips.length > 0) {
        // Community API works without a key (strict daily quota).
      } else {
        return fixtureResult();
      }
    }

    if (ips.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    const useEnterprise = config.apiTier === "enterprise" && Boolean(config.apiKey?.trim());
    const apiKey = config.apiKey?.trim();
    const claims: NormalizedClaim[] = [];
    let quotaUsedPct: number | undefined;
    let newest = 0;
    const cacheStatus = createVendorCacheStatusTracker();

    for (const ip of ips) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      const pullConfig: Record<string, unknown> = {
        apiTier: useEnterprise ? "enterprise" : undefined,
        allowUnauthenticated: !apiKey?.trim(),
      };

      const cached = await withVendorEnrichmentCache({
        lastFetchedByTenantId: ctx.tenantId,
        kind: "greynoise",
        indicatorType: "ip",
        indicatorValue: ip,
        pullConfig,
        bypassCache: ctx.bypassVendorCache,
        fetch: async () => {
          const result = useEnterprise
            ? await pullEnterpriseIp(ip, apiKey!, http, ctx.signal, ctx.lastPullAt)
            : await pullCommunityIp(ip, apiKey, http, ctx.signal, ctx.lastPullAt);
          return {
            claims: result.claim ? [result.claim] : [],
            quotaUsedPct: result.quotaUsedPct,
          };
        },
      });

      cacheStatus.record(cached);
      if (cached.quotaUsedPct != null) quotaUsedPct = cached.quotaUsedPct;
      for (const claim of cached.claims) {
        claims.push(claim);
        const t = new Date(claim.observedAt).getTime();
        if (t > newest) newest = t;
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      quotaUsedPct,
      ...cacheStatus.result(),
    };
  },
};

function resolvePullTargets(config: GreyNoiseConfig, ctx: AdapterContext): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [
    ...(config.watchlistIps ?? []),
    ...(ctx.inventoryIndicators?.map((i) => i.value) ?? []),
  ]) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

async function pullCommunityIp(
  ip: string,
  apiKey: string | undefined,
  http: typeof fetch,
  signal: AbortSignal | undefined,
  lastPullAt: string | undefined
): Promise<{ claim: NormalizedClaim | null; quotaUsedPct?: number }> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (apiKey?.trim()) headers.key = apiKey.trim();

  const res = await http(`${GREYNOISE_BASE}/v3/community/${encodeURIComponent(ip)}`, {
    headers,
    signal,
  });

  throwForGreyNoiseStatus(res);

  const headerQuota = res.headers.get(QUOTA_HEADER);
  const quotaUsedPct = headerQuota ? Number(headerQuota) / 100 : undefined;

  if (res.status === 404) {
    return { claim: null, quotaUsedPct };
  }

  const body = (await res.json()) as GreyNoiseCommunityResponse;
  return {
    claim: normalizeCommunity(body, lastPullAt),
    quotaUsedPct,
  };
}

async function pullEnterpriseIp(
  ip: string,
  apiKey: string,
  http: typeof fetch,
  signal: AbortSignal | undefined,
  lastPullAt: string | undefined
): Promise<{ claim: NormalizedClaim | null; quotaUsedPct?: number }> {
  const res = await http(`${GREYNOISE_BASE}/v2/noise/context/${encodeURIComponent(ip)}`, {
    headers: { key: apiKey, accept: "application/json" },
    signal,
  });

  throwForGreyNoiseStatus(res);

  const headerQuota = res.headers.get(QUOTA_HEADER);
  const quotaUsedPct = headerQuota ? Number(headerQuota) / 100 : undefined;
  const body = (await res.json()) as GreyNoiseContextResponse;

  if (!body.seen) return { claim: null, quotaUsedPct };

  return {
    claim: normalizeEnterprise(body, lastPullAt),
    quotaUsedPct,
  };
}

function throwForGreyNoiseStatus(res: Response) {
  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "GreyNoise rejected the API key");
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "GreyNoise rate limit hit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `GreyNoise returned ${res.status}`);
  }
  if (res.status === 404) {
    return;
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `GreyNoise returned ${res.status}`);
  }
}

function communityObservedAt(lastSeen?: string): string {
  if (!lastSeen) return new Date().toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(lastSeen)) {
    return `${lastSeen}T12:00:00.000Z`;
  }
  return lastSeen;
}

function communityHasSignal(body: GreyNoiseCommunityResponse): boolean {
  return Boolean(body.noise || body.riot);
}

function normalizeCommunity(
  body: GreyNoiseCommunityResponse,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  if (!communityHasSignal(body)) return null;

  const classification =
    body.classification ?? (body.riot ? "benign" : body.noise ? "unknown" : undefined);
  if (!classification) return null;

  const observedAt = communityObservedAt(body.last_seen);
  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const signal: NormalizedClaim["signal"] =
    classification === "malicious"
      ? "supporting"
      : classification === "benign" || (classification === "unknown" && body.noise)
        ? "contradicting"
        : "neutral";

  const tags: string[] = [];
  if (body.riot) tags.push("riot");
  if (body.noise) tags.push("internet-noise");

  const isMassScanner = Boolean(body.noise && classification === "benign" && !body.riot);

  const summaryParts = [`GreyNoise: ${classification}`];
  if (body.name && body.name !== "unknown") {
    summaryParts[0] = `GreyNoise: ${classification} (${body.name})`;
  }
  if (body.riot) summaryParts.push("· RIOT known service");
  else if (body.noise) summaryParts.push("· internet noise");
  if (body.last_seen) summaryParts.push(`· last seen ${body.last_seen}`);

  return {
    externalId: `greynoise:community:${body.ip}:${observedAt}`,
    indicatorType: "ip",
    indicatorValue: body.ip,
    claimType: "reputation_assertion",
    claimSummary: summaryParts.join(" "),
    sourceConfidence:
      classification === "malicious" ? 0.85 : classification === "benign" ? 0.9 : 0.5,
    observedAt,
    assertedAt: observedAt,
    signal,
    hints: {
      isMassScanner,
      tags,
    },
  };
}

function normalizeEnterprise(
  body: GreyNoiseContextResponse,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  if (!body.classification) return null;
  const observedAt = body.last_seen ?? body.first_seen ?? new Date().toISOString();
  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const isMassScanner = body.metadata?.category === "mass_scanner";

  const signal: NormalizedClaim["signal"] =
    body.classification === "malicious"
      ? "supporting"
      : body.classification === "benign" ||
          (body.classification === "unknown" && isMassScanner)
        ? "contradicting"
        : "neutral";

  return {
    externalId: `greynoise:enterprise:${body.ip}:${observedAt}`,
    indicatorType: "ip",
    indicatorValue: body.ip,
    claimType: "reputation_assertion",
    claimSummary: `GreyNoise: ${body.classification}${
      body.actor ? ` (${body.actor})` : ""
    }`,
    sourceConfidence:
      body.classification === "malicious" ? 0.85 : body.classification === "benign" ? 0.9 : 0.5,
    observedAt,
    assertedAt: observedAt,
    signal,
    hints: {
      isMassScanner,
      tags: body.tags ?? [],
    },
  };
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "greynoise:fixture:185.220.101.42",
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimType: "reputation_assertion",
        claimSummary: "GreyNoise: malicious · internet noise · last seen 2026-06-01",
        sourceConfidence: 0.85,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { isMassScanner: false, tags: ["internet-noise"] },
      },
      {
        externalId: "greynoise:fixture:8.8.8.8",
        indicatorType: "ip",
        indicatorValue: "8.8.8.8",
        claimType: "reputation_assertion",
        claimSummary: "GreyNoise: benign (Google) · RIOT known service · last seen 2026-06-01",
        sourceConfidence: 0.9,
        observedAt: now,
        assertedAt: now,
        signal: "contradicting",
        hints: { isMassScanner: false, tags: ["riot"] },
      },
    ],
    newestObservedAt: now,
    quotaUsedPct: 0,
  };
}
