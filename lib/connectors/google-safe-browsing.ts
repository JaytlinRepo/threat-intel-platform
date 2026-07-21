// Google Safe Browsing adapter — a real maliciousness verdict for URLs/domains.
// This is the list browsers block on: a match is a determination (malware /
// phishing / unwanted software), not an association like OTX pulses. Fills the
// standing broad phishing+malware gap alongside the sparser OpenPhish feed.
// Docs: https://developers.google.com/safe-browsing/v4/lookup-api

import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const GSB_ENDPOINT = "https://safebrowsing.googleapis.com/v4/threatMatches:find";
const CLIENT_ID = "intellescope";
const CLIENT_VERSION = "1.0";

const THREAT_TYPES = [
  "MALWARE",
  "SOCIAL_ENGINEERING",
  "UNWANTED_SOFTWARE",
  "POTENTIALLY_HARMFUL_APPLICATION",
] as const;

// Verdict weight + human label + tag per Safe Browsing threat type. MALWARE and
// SOCIAL_ENGINEERING (phishing) are Google's high-confidence categories.
const THREAT_META: Record<string, { confidence: number; label: string; tag: string }> = {
  MALWARE: { confidence: 0.95, label: "malware", tag: "malware" },
  SOCIAL_ENGINEERING: { confidence: 0.95, label: "phishing / social engineering", tag: "phishing" },
  UNWANTED_SOFTWARE: { confidence: 0.75, label: "unwanted software", tag: "unwanted-software" },
  POTENTIALLY_HARMFUL_APPLICATION: {
    confidence: 0.75,
    label: "potentially harmful application",
    tag: "potentially-harmful-application",
  },
};

interface GoogleSafeBrowsingConfig {
  apiKey?: string;
  lookupValue?: string;
  lookupType?: IndicatorType;
}

interface GsbMatch {
  threatType?: string;
  threat?: { url?: string };
}

/** Build the Safe Browsing threatEntries for the indicator. */
function threatEntries(type: IndicatorType, value: string): Array<{ url: string }> {
  if (type === "url") {
    const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
    return [{ url }];
  }
  // Domain: a root URL exercises Safe Browsing's host-level decompositions, so a
  // host-listed threat matches regardless of the scheme/path we submit.
  return [{ url: `http://${value}/` }];
}

export const googleSafeBrowsingAdapter: Adapter = {
  descriptor: {
    kind: "google_safe_browsing",
    vendor: "Google",
    displayName: "Google Safe Browsing",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper:
          "API key from GCP Credentials with the Safe Browsing API enabled — https://console.cloud.google.com/apis/library/safebrowsing.googleapis.com (free).",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as GoogleSafeBrowsingConfig;
    const value = config.lookupValue?.trim();
    const type = config.lookupType;
    if (!config.apiKey?.trim() || !value || (type !== "domain" && type !== "url")) {
      return { claims: [] };
    }

    const http = ctx.fetch ?? fetch;
    const apiKey = config.apiKey.trim();
    const cached = await withVendorEnrichmentCache({
      lastFetchedByTenantId: ctx.tenantId,
      kind: "google_safe_browsing",
      indicatorType: type,
      indicatorValue: value,
      pullConfig: {},
      bypassCache: ctx.bypassVendorCache,
      fetch: async () => ({ claims: await fetchGsbClaim(type, value, apiKey, http, ctx.signal) }),
    });

    return {
      claims: cached.claims,
      newestObservedAt: cached.claims[0]?.observedAt,
      ...(cached.fromCache ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() } : {}),
    };
  },
};

async function fetchGsbClaim(
  type: IndicatorType,
  value: string,
  apiKey: string,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  let res: Response;
  try {
    res = await http(`${GSB_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        client: { clientId: CLIENT_ID, clientVersion: CLIENT_VERSION },
        threatInfo: {
          threatTypes: THREAT_TYPES,
          platformTypes: ["ANY_PLATFORM"],
          threatEntryTypes: ["URL"],
          threatEntries: threatEntries(type, value),
        },
      }),
      signal,
    });
  } catch {
    throw new AdapterError("transient", "Safe Browsing request failed");
  }

  if (res.status === 400 || res.status === 403) {
    throw new AdapterError("auth", `Safe Browsing rejected the request (${res.status})`);
  }
  if (res.status === 429) {
    throw new AdapterError("rate_limit", "Safe Browsing rate limit exceeded");
  }
  if (!res.ok) {
    throw new AdapterError("transient", `Safe Browsing returned ${res.status}`);
  }

  const body = (await res.json()) as { matches?: GsbMatch[] };
  const matches = body.matches ?? [];
  // Empty is NOT a benign verdict — Safe Browsing only lists known-bad — so a
  // clean response emits no claim.
  if (matches.length === 0) return [];

  const types = [...new Set(matches.map((m) => m.threatType).filter((t): t is string => !!t))];
  const known = types.filter((t) => THREAT_META[t]);
  const meta = (known.length > 0 ? known : types).map(
    (t) => THREAT_META[t] ?? { confidence: 0.8, label: t.toLowerCase().replace(/_/g, " "), tag: t.toLowerCase() }
  );
  const confidence = Math.max(...meta.map((m) => m.confidence));
  const labels = meta.map((m) => m.label);
  const tags = [...new Set(meta.map((m) => m.tag))];

  const now = new Date().toISOString();
  const claim: NormalizedClaim = {
    externalId: `gsb:${type}:${value.toLowerCase()}`,
    indicatorType: type,
    indicatorValue: value,
    claimType: "reputation_assertion",
    claimSummary: `Google Safe Browsing flags this as ${labels.join(" + ")}`,
    sourceConfidence: confidence,
    observedAt: now,
    assertedAt: now,
    signal: "supporting",
    hints: { tags },
  };
  return [claim];
}
