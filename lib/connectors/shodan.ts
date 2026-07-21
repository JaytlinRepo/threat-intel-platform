// Shodan adapter — IP host profile (ports, banners, CVEs, org). Free membership
// API tier includes monthly query credits. Used for on-demand enrichment only.

import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { createVendorCacheStatusTracker, withVendorEnrichmentCache } from "../enrichment/cache";

const SHODAN_BASE = "https://api.shodan.io";

interface ShodanConfig {
  apiKey?: string;
  watchlistIps?: string[];
}

interface ShodanHostResponse {
  ip_str?: string;
  ports?: number[];
  vulns?: string[];
  org?: string;
  isp?: string;
  asn?: string;
  hostnames?: string[];
  tags?: string[];
  last_update?: string;
}

export const shodanAdapter: Adapter = {
  descriptor: {
    kind: "shodan",
    vendor: "Shodan",
    displayName: "Shodan",
    defaultPollIntervalMinutes: 1440,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper:
          "Membership API key from https://account.shodan.io — free tier includes monthly host lookup credits.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as ShodanConfig;
    if (!cfg.apiKey?.trim()) {
      return fixtureResult();
    }

    const ips = resolvePullTargets(cfg);
    if (ips.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    const claims: NormalizedClaim[] = [];
    let newest = 0;
    const cacheStatus = createVendorCacheStatusTracker();

    for (const ip of ips) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      const cached = await withVendorEnrichmentCache({
        lastFetchedByTenantId: ctx.tenantId,
        kind: "shodan",
        indicatorType: "ip",
        indicatorValue: ip,
        pullConfig: { apiKey: "[redacted]" },
        bypassCache: ctx.bypassVendorCache,
        fetch: async () => {
          const claim = await pullHost(ip, cfg.apiKey!.trim(), http, ctx.signal);
          return { claims: claim ? [claim] : [] };
        },
      });

      cacheStatus.record(cached);
      for (const claim of cached.claims) {
        claims.push(claim);
        const t = new Date(claim.observedAt).getTime();
        if (t > newest) newest = t;
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      ...cacheStatus.result(),
    };
  },
};

function resolvePullTargets(config: ShodanConfig): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of config.watchlistIps ?? []) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

async function shodanAccessDeniedMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    const detail = body.error?.trim();
    if (detail?.toLowerCase().includes("membership")) {
      return "Shodan host lookup requires a Membership API key with query credits — enable Membership (free tier available) at https://account.shodan.io";
    }
    if (detail) return detail;
  } catch {
    // Response body was not JSON — fall through to generic message.
  }
  return "Shodan denied host lookup for this API key — check plan and query credits at https://account.shodan.io";
}

async function pullHost(
  ip: string,
  apiKey: string,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim | null> {
  const res = await http(
    `${SHODAN_BASE}/shodan/host/${encodeURIComponent(ip)}?key=${encodeURIComponent(apiKey)}&minify=true`,
    { headers: { accept: "application/json" }, signal }
  );

  if (res.status === 401) {
    throw new AdapterError("auth", "Shodan rejected the API key — verify it at https://account.shodan.io");
  }
  if (res.status === 403) {
    throw new AdapterError("auth", await shodanAccessDeniedMessage(res));
  }
  if (res.status === 404) {
    return null;
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Shodan rate limit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `Shodan ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `Shodan ${res.status}`);
  }

  const body = (await res.json()) as ShodanHostResponse;
  return hostToClaim(ip, body);
}

function hostToClaim(ip: string, body: ShodanHostResponse): NormalizedClaim {
  const observedAt = body.last_update
    ? new Date(body.last_update).toISOString()
    : new Date().toISOString();
  const ports = (body.ports ?? []).slice(0, 8);
  const vulns = (body.vulns ?? []).slice(0, 5);
  const hostnames = (body.hostnames ?? []).slice(0, 3);

  const parts: string[] = [];
  if (body.org || body.isp) parts.push(body.org ?? body.isp!);
  if (body.asn) parts.push(body.asn);
  if (ports.length > 0) {
    parts.push(`open ports ${ports.join(", ")}`);
  }
  if (vulns.length > 0) {
    parts.push(`${vulns.length} known CVE${vulns.length === 1 ? "" : "s"} (${vulns.join(", ")})`);
  }
  if (hostnames.length > 0) {
    parts.push(`hostnames ${hostnames.join(", ")}`);
  }

  const summary =
    parts.length > 0
      ? `Shodan: ${parts.join(" · ")}`
      : "Shodan: host observed on the internet.";

  return {
    externalId: `shodan:${ip}:${observedAt.slice(0, 10)}`,
    indicatorType: "ip",
    indicatorValue: ip,
    claimType: "network_telemetry",
    claimSummary: summary,
    sourceConfidence: vulns.length > 0 ? 0.75 : 0.6,
    observedAt,
    assertedAt: observedAt,
    signal: vulns.length > 0 ? "supporting" : "neutral",
    hints: {
      tags: [...(body.tags ?? []), ...(vulns.length > 0 ? ["shodan-vuln"] : ["shodan"])],
      // Surface CVEs structurally so the CVE reference layer (NVD/KEV/EPSS) can
      // resolve them — see lib/enrichment/cve-references.ts.
      ...(vulns.length > 0
        ? {
            cveLinks: vulns.map((cveId) => ({
              cveId,
              relationshipType: "vendor_attributed" as const,
              context: "Shodan host banner",
            })),
          }
        : {}),
    },
  };
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "shodan:fixture:ip",
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimType: "network_telemetry",
        claimSummary:
          "Shodan: Tor Project · AS60729 · open ports 443, 9001 · hostnames tor-exit.example",
        sourceConfidence: 0.6,
        observedAt: now,
        assertedAt: now,
        signal: "neutral",
        hints: { tags: ["tor", "shodan"] },
      },
    ],
    newestObservedAt: now,
  };
}
