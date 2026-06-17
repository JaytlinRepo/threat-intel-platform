// Abuse.ch adapter — pulls recent malicious URLs from the URLhaus feed.
// URLhaus is one of three Abuse.ch projects (alongside ThreatFox and
// MalwareBazaar); we start here because URL IOCs map cleanly to our model.
//
// API ref: POST https://urlhaus-api.abuse.ch/v1/urls/recent/
// Auth: Auth-Key header (optional at low volume; required for production use).
//
// When no API key is configured the adapter returns a deterministic fixture
// aligned with lib/reference-iocs.ts (workbench seed narrative).

import { REF } from "../reference-iocs";
// so the prototype can demo the end-to-end pipeline without a live account.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

const URLHAUS_BASE = "https://urlhaus-api.abuse.ch/v1";

interface AbuseChConfig {
  apiKey?: string;
  /** Max records per pull — URLhaus caps at 1000. */
  limit?: number;
}

interface UrlhausRecentResponse {
  query_status: string;
  urls?: UrlhausEntry[];
}

interface UrlhausEntry {
  id: string;
  url: string;
  url_status: string;
  host: string;
  dateadded: string;
  threat: string;
  tags?: string[];
}

export const abuseChAdapter: Adapter = {
  descriptor: {
    kind: "abuse_ch",
    vendor: "Abuse.ch",
    displayName: "Abuse.ch (URLhaus)",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "Auth-Key",
        kind: "secret",
        helper:
          "URLhaus API key from abuse.ch — required for sustained polling; fixture mode works without one.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as AbuseChConfig;
    if (!cfg.apiKey) {
      return fixtureResult();
    }

    const http = ctx.fetch ?? fetch;
    const limit = Math.min(cfg.limit ?? 100, 1000);
    const res = await http(`${URLHAUS_BASE}/urls/recent/`, {
      method: "POST",
      headers: {
        "Auth-Key": cfg.apiKey,
        accept: "application/json",
        "content-type": "application/json",
      },
      body: JSON.stringify({ limit }),
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "URLhaus rejected the Auth-Key");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "URLhaus rate limit", retry);
    }
    if (res.status >= 500) {
      throw new AdapterError("transient", `URLhaus ${res.status}`);
    }
    if (!res.ok) {
      throw new AdapterError("permanent", `URLhaus ${res.status}`);
    }

    const body = (await res.json()) as UrlhausRecentResponse;
    if (body.query_status !== "ok" || !body.urls?.length) {
      return { claims: [], newestObservedAt: undefined };
    }

    const claims: NormalizedClaim[] = [];
    let newest = 0;

    for (const entry of body.urls) {
      const claim = normalize(entry, ctx.lastPullAt);
      if (!claim) continue;
      claims.push(claim);
      const t = new Date(claim.observedAt).getTime();
      if (t > newest) newest = t;
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
    };
  },
};

function normalize(
  entry: UrlhausEntry,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  const observedAt = entry.dateadded;
  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  return {
    externalId: `abusech:urlhaus:${entry.id}`,
    indicatorType: "url",
    indicatorValue: entry.url,
    claimType: "reputation_assertion",
    claimSummary: `URLhaus: ${entry.threat} (${entry.url_status}) — ${entry.host}`,
    sourceConfidence: entry.url_status === "online" ? 0.8 : 0.6,
    observedAt,
    assertedAt: observedAt,
    signal: "supporting",
    hints: {
      tags: [...(entry.tags ?? []), entry.threat, "urlhaus"],
    },
  };
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "abusech:fixture:url-1",
        indicatorType: "url",
        indicatorValue: REF.pdfLureUrl.replace("[.]", "."),
        claimType: "reputation_assertion",
        claimSummary: "URLhaus: malware_download (online) — cdn-deliv.xyz",
        sourceConfidence: 0.8,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["malware_download", "urlhaus", "phishing"] },
      },
      {
        externalId: "abusech:fixture:url-2",
        indicatorType: "domain",
        indicatorValue: REF.provisionalDomain,
        claimType: "reputation_assertion",
        claimSummary: "URLhaus: malware_download (online) — update-tenant-prod.net",
        sourceConfidence: 0.75,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["malware_download", "urlhaus"] },
      },
    ],
    newestObservedAt: now,
  };
}
