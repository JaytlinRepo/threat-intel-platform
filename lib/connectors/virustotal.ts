// VirusTotal v3 adapter — pulls entity reports for a tenant watchlist of
// indicators (IPs, domains, file hashes). VT's per-entity endpoints return
// last_analysis_stats; we map malicious + suspicious detections to a
// reputation_assertion claim. Free-tier keys work; the adapter surfaces
// quota via the x-apihub-quota-* headers when present.
//
// API docs: https://docs.virustotal.com/reference/overview
//
// No API key → deterministic fixture for prototype demos.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

const VT_BASE = "https://www.virustotal.com/api/v3";

interface VirusTotalConfig {
  apiKey?: string;
  /** Values to enrich on each pull — prototype seeds from inventory;
   *  production reads the per-tenant watchlist. */
  watchlist?: string[];
}

interface VTEntityResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      last_analysis_date?: number;
      last_analysis_stats?: {
        malicious: number;
        suspicious: number;
        harmless: number;
        undetected: number;
      };
      reputation?: number;
      tags?: string[];
    };
  };
}

export const virustotalAdapter: Adapter = {
  descriptor: {
    kind: "virustotal",
    vendor: "Google",
    displayName: "VirusTotal",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper: "VirusTotal API key (v3). Public API tier is sufficient for prototyping.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as VirusTotalConfig;
    if (!config.apiKey) {
      return fixtureResult();
    }

    const values = config.watchlist ?? [];
    if (values.length === 0) {
      return { claims: [], newestObservedAt: undefined };
    }

    const claims: NormalizedClaim[] = [];
    let quotaUsedPct: number | undefined;
    let newest = 0;

    for (const value of values) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }

      const route = entityRoute(value);
      if (!route) continue;

      const res = await fetch(`${VT_BASE}/${route}`, {
        headers: { "x-apikey": config.apiKey, accept: "application/json" },
        signal: ctx.signal,
      });

      if (res.status === 401 || res.status === 403) {
        throw new AdapterError("auth", "VirusTotal rejected the API key");
      }
      if (res.status === 429) {
        const retry = Number(res.headers.get("retry-after") ?? "60");
        throw new AdapterError("rate_limit", "VirusTotal rate limit hit", retry);
      }
      if (res.status >= 500) {
        throw new AdapterError("transient", `VirusTotal returned ${res.status}`);
      }
      if (!res.ok) {
        throw new AdapterError("permanent", `VirusTotal returned ${res.status}`);
      }

      const quotaRemaining = res.headers.get("x-apihub-quota-remaining");
      const quotaMax = res.headers.get("x-apihub-quota-max");
      if (quotaRemaining && quotaMax) {
        const max = Number(quotaMax);
        const rem = Number(quotaRemaining);
        if (max > 0) quotaUsedPct = 1 - rem / max;
      }

      const body = (await res.json()) as VTEntityResponse;
      const claim = normalize(body, value, ctx.lastPullAt);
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

function entityRoute(value: string): string | null {
  const trimmed = value.trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed) || /^[0-9a-fA-F:]+$/.test(trimmed)) {
    return `ip_addresses/${encodeURIComponent(trimmed)}`;
  }
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) {
    return `files/${trimmed.toLowerCase()}`;
  }
  if (/^[a-fA-F0-9]{32}$/.test(trimmed)) {
    return `files/${trimmed.toLowerCase()}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return `urls/${urlId(trimmed)}`;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return null;
  }
  if (/^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(trimmed)) {
    return `domains/${encodeURIComponent(trimmed)}`;
  }
  return null;
}

function urlId(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function normalize(
  body: VTEntityResponse,
  value: string,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  const attrs = body.data.attributes;
  const stats = attrs.last_analysis_stats;
  if (!stats) return null;

  const observedAt = attrs.last_analysis_date
    ? new Date(attrs.last_analysis_date * 1000).toISOString()
    : new Date().toISOString();

  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const malicious = stats.malicious + stats.suspicious;
  const total = malicious + stats.harmless + stats.undetected;
  const ratio = total > 0 ? malicious / total : 0;

  const signal: NormalizedClaim["signal"] =
    ratio >= 0.15 ? "supporting" : ratio <= 0.02 ? "contradicting" : "neutral";

  const indicatorType = claimTypeForValue(value);

  return {
    externalId: `virustotal:${body.data.type}:${body.data.id}:${observedAt}`,
    indicatorType,
    indicatorValue: value.trim(),
    claimType: "reputation_assertion",
    claimSummary: `VirusTotal: ${stats.malicious} malicious · ${stats.suspicious} suspicious · ${stats.harmless} harmless (${total} engines)`,
    sourceConfidence: Math.max(0.35, Math.min(0.95, ratio)),
    observedAt,
    assertedAt: observedAt,
    signal,
    hints: { tags: attrs.tags ?? [] },
  };
}

function claimTypeForValue(value: string): NormalizedClaim["indicatorType"] {
  const trimmed = value.trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed) || /^[0-9a-fA-F:]+$/.test(trimmed)) return "ip";
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) return "hash_sha256";
  if (/^[a-fA-F0-9]{32}$/.test(trimmed)) return "hash_md5";
  if (/^https?:\/\//i.test(trimmed)) return "url";
  return "domain";
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "virustotal:fixture:sha256",
        indicatorType: "hash_sha256",
        indicatorValue: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        claimType: "reputation_assertion",
        claimSummary: "VirusTotal: 38 malicious · 4 suspicious · 2 harmless (44 engines)",
        sourceConfidence: 0.82,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["emotet", "trojan"] },
      },
      {
        externalId: "virustotal:fixture:domain",
        indicatorType: "domain",
        indicatorValue: "update-cdn.example.net",
        claimType: "reputation_assertion",
        claimSummary: "VirusTotal: 0 malicious · 1 suspicious · 12 harmless (13 engines)",
        sourceConfidence: 0.45,
        observedAt: now,
        assertedAt: now,
        signal: "neutral",
        hints: { tags: ["phishing"] },
      },
    ],
    newestObservedAt: now,
    quotaUsedPct: 0.12,
  };
}
