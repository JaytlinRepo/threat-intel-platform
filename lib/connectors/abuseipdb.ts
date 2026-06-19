// AbuseIPDB adapter — IP reputation via API v2 check endpoint.
// Docs: https://docs.abuseipdb.com/
//
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const ABUSEIPDB_BASE = "https://api.abuseipdb.com/api/v2";

interface AbuseIPDBConfig {
  apiKey?: string;
  watchlistIps?: string[];
  /** Report window in days (1–365). Default 90 for enrichment. */
  maxAgeInDays?: number;
}

interface AbuseIPDBCheckResponse {
  data: {
    ipAddress: string;
    abuseConfidenceScore: number;
    totalReports: number;
    numDistinctUsers?: number;
    lastReportedAt?: string;
    countryCode?: string;
    countryName?: string;
    usageType?: string;
    isp?: string;
    domain?: string;
    isWhitelisted?: boolean;
    isPublic?: boolean;
  };
}

export const abuseipdbAdapter: Adapter = {
  descriptor: {
    kind: "abuseipdb",
    vendor: "AbuseIPDB",
    displayName: "AbuseIPDB",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper:
          "API key from https://www.abuseipdb.com/account/api — free tier includes 1,000 checks/day.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as AbuseIPDBConfig;
    const ips = resolvePullTargets(config, ctx);

    if (!config.apiKey?.trim()) {
      return fixtureResult();
    }

    if (ips.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    const maxAgeInDays = config.maxAgeInDays ?? 90;
    const claims: NormalizedClaim[] = [];
    let newest = 0;

    for (const ip of ips) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      const pullConfig = { maxAgeInDays };

      const cached = await withVendorEnrichmentCache({
        lastFetchedByTenantId: ctx.tenantId,
        kind: "abuseipdb",
        indicatorType: "ip",
        indicatorValue: ip,
        pullConfig,
        bypassCache: ctx.bypassVendorCache,
        fetch: async () => {
          const result = await checkIp(ip, config.apiKey!.trim(), maxAgeInDays, http, ctx.signal);
          return {
            claims: result.claim ? [result.claim] : [],
          };
        },
      });

      for (const claim of cached.claims) {
        claims.push(claim);
        const t = new Date(claim.observedAt).getTime();
        if (t > newest) newest = t;
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
    };
  },
};

function resolvePullTargets(config: AbuseIPDBConfig, ctx: AdapterContext): string[] {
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

async function checkIp(
  ip: string,
  apiKey: string,
  maxAgeInDays: number,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<{ claim: NormalizedClaim | null }> {
  const url = new URL(`${ABUSEIPDB_BASE}/check`);
  url.searchParams.set("ipAddress", ip);
  url.searchParams.set("maxAgeInDays", String(maxAgeInDays));

  const res = await http(url.toString(), {
    headers: {
      Accept: "application/json",
      Key: apiKey,
    },
    signal,
  });

  await throwForAbuseIPDBStatus(res);

  const body = (await res.json()) as AbuseIPDBCheckResponse;
  const data = body.data;
  if (!data?.ipAddress) return { claim: null };

  return { claim: claimFromCheck(data, maxAgeInDays) };
}

function claimFromCheck(
  data: AbuseIPDBCheckResponse["data"],
  maxAgeInDays: number
): NormalizedClaim {
  const score = data.abuseConfidenceScore ?? 0;
  const reports = data.totalReports ?? 0;
  const observedAt = data.lastReportedAt
    ? new Date(data.lastReportedAt).toISOString()
    : new Date().toISOString();

  const parts = [
    `AbuseIPDB: ${score}% abuse confidence`,
    reports > 0 ? `${reports} report${reports === 1 ? "" : "s"} (${maxAgeInDays}d)` : "no reports",
  ];
  if (data.countryCode) parts.push(data.countryCode);
  if (data.usageType) parts.push(data.usageType);
  if (data.isp) parts.push(data.isp);

  const tags: string[] = [];
  if (data.usageType) tags.push(data.usageType.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  if (data.isWhitelisted) tags.push("whitelisted");

  let signal: NormalizedClaim["signal"] = "neutral";
  if (data.isWhitelisted) signal = "contradicting";
  else if (score >= 25) signal = "supporting";

  return {
    externalId: `abuseipdb:${data.ipAddress}:${observedAt.slice(0, 10)}`,
    indicatorType: "ip",
    indicatorValue: data.ipAddress,
    claimType: "reputation_assertion",
    claimSummary: parts.join(" · "),
    sourceConfidence: Math.min(1, Math.max(0, score / 100)),
    observedAt,
    assertedAt: new Date().toISOString(),
    signal,
    hints: tags.length > 0 ? { tags } : undefined,
  };
}

async function throwForAbuseIPDBStatus(res: Response): Promise<void> {
  if (res.ok) return;
  let detail: string | undefined;
  try {
    const body = (await res.json()) as { errors?: Array<{ detail?: string }> };
    detail = body.errors?.[0]?.detail;
  } catch {
    /* ignore */
  }
  const msg = detail ?? res.statusText ?? `HTTP ${res.status}`;
  if (res.status === 429) throw new AdapterError("transient", `AbuseIPDB rate limit: ${msg}`);
  throw new AdapterError("permanent", msg);
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "abuseipdb:fixture:185.220.101.42",
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimType: "reputation_assertion",
        claimSummary:
          "AbuseIPDB: 12% abuse confidence · 3 reports (90d) · DE · Fixed Line ISP",
        sourceConfidence: 0.12,
        observedAt: now,
        assertedAt: now,
        signal: "neutral",
      },
    ],
    newestObservedAt: now,
  };
}
