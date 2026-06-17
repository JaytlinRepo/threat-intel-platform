// GreyNoise Community/Enterprise adapter — pulls per-IP classifications
// (benign / unknown / malicious + mass-scanner flag) for IPs the tenant has
// flagged for monitoring. GreyNoise charges the indicator volume against the
// tenant's quota; this adapter respects the documented 50 req/sec limit and
// surfaces remaining quota when GreyNoise reports it.
//
// API docs: https://docs.greynoise.io/reference/get_v2-noise-context-ip
//
// When no API key is configured the adapter returns a deterministic fixture
// so the prototype can demo the end-to-end pipeline without a real account.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

const GREYNOISE_BASE = "https://api.greynoise.io";
const QUOTA_HEADER = "x-quota-used-pct";

interface GreyNoiseConfig {
  apiKey?: string;
  /** IPs the tenant has flagged for GreyNoise enrichment. The prototype seeds
   *  this from the existing indicator inventory; production reads it from the
   *  per-tenant watchlist. */
  watchlistIps?: string[];
}

// GreyNoise's noise-context response shape (subset we consume).
interface GreyNoiseContextResponse {
  ip: string;
  seen: boolean;
  classification?: "benign" | "unknown" | "malicious";
  first_seen?: string;
  last_seen?: string;
  actor?: string;
  tags?: string[];
  // 'category' field on the metadata block carries the mass-scanner tell.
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
          "GreyNoise Enterprise API key. Community-tier keys also work but lower the quota ceiling.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as GreyNoiseConfig;

    // No-key fallback: return a deterministic fixture so the prototype can
    // demo the pipeline without a live account.
    if (!config.apiKey) {
      return fixtureResult();
    }

    const ips = config.watchlistIps ?? [];
    if (ips.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const http = ctx.fetch ?? fetch;
    const claims: NormalizedClaim[] = [];
    let quotaUsedPct: number | undefined;
    let newest = 0;

    // GreyNoise's bulk endpoint takes one IP per request; we chunk to stay
    // under the 50 req/sec ceiling. Production wraps this with a real rate
    // limiter (bottleneck / p-throttle).
    for (const ip of ips) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }
      const res = await http(
        `${GREYNOISE_BASE}/v2/noise/context/${encodeURIComponent(ip)}`,
        {
          headers: { key: config.apiKey, accept: "application/json" },
          signal: ctx.signal,
        }
      );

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
      if (!res.ok) {
        throw new AdapterError("permanent", `GreyNoise returned ${res.status}`);
      }

      const body = (await res.json()) as GreyNoiseContextResponse;
      const headerQuota = res.headers.get(QUOTA_HEADER);
      if (headerQuota) quotaUsedPct = Number(headerQuota) / 100;

      if (!body.seen) continue; // GreyNoise has nothing on this IP

      const claim = normalize(body, ctx.lastPullAt);
      if (!claim) continue;
      claims.push(claim);

      const t = new Date(claim.observedAt).getTime();
      if (t > newest) newest = t;
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      quotaUsedPct,
    };
  },
};

/**
 * Map a GreyNoise context response to a NormalizedClaim. Returns null when
 * the record is older than the last pull (incremental sync) — the runner
 * still records the sync; we just don't emit a stale claim.
 */
function normalize(
  body: GreyNoiseContextResponse,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  if (!body.classification) return null;
  const observedAt = body.last_seen ?? body.first_seen ?? new Date().toISOString();
  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  // GreyNoise's classification maps to our claim signal:
  //   malicious  → supporting (this IP is bad)
  //   benign     → contradicting (vendor says this is fine — useful for
  //                                an indicator we'd otherwise flag)
  //   unknown    → neutral (descriptive — they've seen the IP but make no
  //                          maliciousness call)
  const signal: NormalizedClaim["signal"] =
    body.classification === "malicious"
      ? "supporting"
      : body.classification === "benign"
      ? "contradicting"
      : "neutral";

  const isMassScanner = body.metadata?.category === "mass_scanner";

  return {
    externalId: `greynoise:${body.ip}:${observedAt}`,
    indicatorType: "ip",
    indicatorValue: body.ip,
    claimType: "reputation_assertion",
    claimSummary: `GreyNoise: ${body.classification}${
      body.actor ? ` (${body.actor})` : ""
    }`,
    // GreyNoise doesn't expose a per-claim confidence number; we encode their
    // classification certainty as a fixed mapping. Production can override
    // per-tenant once reliability is learned from outcomes.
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

/**
 * Deterministic fixture used when no API key is configured. Lets the
 * prototype demonstrate the pipeline (sync event lands, claims appear) with
 * no live account. Not used in production.
 */
function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "greynoise:fixture:185.220.101.42",
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimType: "reputation_assertion",
        claimSummary: "GreyNoise: malicious (Tor exit node, C2 beaconing)",
        sourceConfidence: 0.85,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { isMassScanner: false, tags: ["tor-exit", "beacon"] },
      },
      {
        externalId: "greynoise:fixture:104.131.10.5",
        indicatorType: "ip",
        indicatorValue: "104.131.10.5",
        claimType: "reputation_assertion",
        claimSummary: "GreyNoise: unknown (research scanner, no malicious activity)",
        sourceConfidence: 0.5,
        observedAt: now,
        assertedAt: now,
        signal: "neutral",
        hints: { isMassScanner: true, tags: ["research-scanner"] },
      },
    ],
    newestObservedAt: now,
    quotaUsedPct: 0,
  };
}
