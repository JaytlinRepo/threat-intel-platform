// Abuse.ch adapter — URLhaus bulk sync plus on-demand ThreatFox / MalwareBazaar /
// URLhaus lookups for enrichment.
//
// Sync: POST urlhaus-api.abuse.ch/v1/urls/recent/
// Enrichment: ThreatFox search_ioc, MalwareBazaar get_info, URLhaus url lookup

import { REF } from "../reference-iocs";
import { isHashIndicatorType } from "../scoring-hash";
import type { IndicatorType } from "../types";
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const URLHAUS_BASE = "https://urlhaus-api.abuse.ch/v1";
const THREATFOX_BASE = "https://threatfox-api.abuse.ch/api/v1";
const MALWAREBAZAAR_BASE = "https://mb-api.abuse.ch/api/v1";

interface AbuseChConfig {
  apiKey?: string;
  limit?: number;
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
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

interface UrlhausUrlResponse {
  query_status: string;
  id?: string;
  url?: string;
  url_status?: string;
  host?: string;
  dateadded?: string;
  threat?: string;
  tags?: string[];
}

interface ThreatFoxResponse {
  query_status: string;
  data?: ThreatFoxIoc[];
}

interface ThreatFoxIoc {
  id: string;
  ioc: string;
  ioc_type: string;
  threat_type: string;
  malware: string;
  malware_printable: string;
  confidence_level: number;
  first_seen_utc: string;
  last_seen_utc?: string;
  tags?: string[];
}

interface MalwareBazaarResponse {
  query_status: string;
  data?: Array<{
    sha256_hash: string;
    md5_hash?: string;
    file_name?: string;
    file_type?: string;
    signature?: string;
    tags?: string[];
    first_seen?: string;
  }>;
}

export const abuseChAdapter: Adapter = {
  descriptor: {
    kind: "abuse_ch",
    vendor: "Abuse.ch",
    displayName: "Abuse.ch (URLhaus · ThreatFox · MalwareBazaar)",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "Auth-Key",
        kind: "secret",
        helper:
          "Single abuse.ch Auth-Key covers URLhaus, ThreatFox, and MalwareBazaar APIs.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as AbuseChConfig;
    if (cfg.enrichmentMode === "lookup" && cfg.lookupValue && cfg.lookupType) {
      if (!cfg.apiKey?.trim()) {
        return lookupFixture(cfg.lookupType, cfg.lookupValue);
      }
      return pullIndicatorLookup(cfg, ctx);
    }

    if (!cfg.apiKey) {
      return fixtureResult();
    }

    return pullUrlhausRecent(cfg, ctx);
  },
};

async function pullUrlhausRecent(cfg: AbuseChConfig, ctx: AdapterContext): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const limit = Math.min(cfg.limit ?? 100, 1000);
  const res = await http(`${URLHAUS_BASE}/urls/recent/`, {
    method: "POST",
    headers: {
      "Auth-Key": cfg.apiKey!,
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
    const claim = normalizeUrlhaus(entry, ctx.lastPullAt);
    if (!claim) continue;
    claims.push(claim);
    const t = new Date(claim.observedAt).getTime();
    if (t > newest) newest = t;
  }

  return {
    claims,
    newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
  };
}

async function pullIndicatorLookup(
  cfg: AbuseChConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const value = cfg.lookupValue!.trim();
  const type = cfg.lookupType!;

  const cached = await withVendorEnrichmentCache({
    lastFetchedByTenantId: ctx.tenantId,
    kind: "abuse_ch",
    indicatorType: type,
    indicatorValue: value,
    pullConfig: {},
    bypassCache: ctx.bypassVendorCache,
    fetch: async () => ({ claims: await fetchAbuseChLookupClaims(cfg, type, value, http, ctx.signal) }),
  });

  return {
    claims: cached.claims,
    newestObservedAt: cached.claims[0]?.observedAt,
    ...(cached.fromCache ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() } : {}),
  };
}

async function fetchAbuseChLookupClaims(
  cfg: AbuseChConfig,
  type: IndicatorType,
  value: string,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  if (type === "url") {
    const res = await http(`${URLHAUS_BASE}/url/`, {
      method: "POST",
      headers: abuseHeaders(cfg.apiKey!),
      body: JSON.stringify({ url: value }),
      signal,
    });
    await assertAbuseOk(res, "URLhaus");
    const raw = await res.text();
    if (!raw.trim()) {
      return [];
    }
    const body = JSON.parse(raw) as UrlhausUrlResponse;
    if (body.query_status !== "ok" || !body.url) {
      return [];
    }
    const claim = urlhausLookupToClaim(body);
    return claim ? [claim] : [];
  }

  if (isHashIndicatorType(type)) {
    const res = await http(`${MALWAREBAZAAR_BASE}/`, {
      method: "POST",
      headers: abuseHeaders(cfg.apiKey!),
      body: JSON.stringify({ query: "get_info", hash: value }),
      signal,
    });
    await assertAbuseOk(res, "MalwareBazaar");
    const body = (await res.json()) as MalwareBazaarResponse;
    if (body.query_status !== "ok" || !body.data?.length) {
      return [];
    }
    return body.data.map((row) => malwareBazaarToClaim(type, value, row));
  }

  if (type === "ip" || type === "domain") {
    const res = await http(`${THREATFOX_BASE}/`, {
      method: "POST",
      headers: abuseHeaders(cfg.apiKey!),
      body: JSON.stringify({ query: "search_ioc", search_term: value }),
      signal,
    });
    await assertAbuseOk(res, "ThreatFox");
    const body = (await res.json()) as ThreatFoxResponse;
    if (body.query_status !== "ok" || !body.data?.length) {
      return [];
    }
    return body.data
      .map((row) => threatFoxToClaim(type, value, row))
      .filter((c): c is NormalizedClaim => c !== null);
  }

  return [];
}

function abuseHeaders(apiKey: string): Record<string, string> {
  return {
    "Auth-Key": apiKey,
    accept: "application/json",
    "content-type": "application/json",
  };
}

async function assertAbuseOk(res: Response, vendor: string): Promise<void> {
  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", `${vendor} rejected the Auth-Key`);
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", `${vendor} rate limit`, retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `${vendor} ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `${vendor} ${res.status}`);
  }
}

function normalizeUrlhaus(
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

function urlhausLookupToClaim(body: UrlhausUrlResponse): NormalizedClaim | null {
  if (!body.url || !body.id) return null;
  const observedAt = body.dateadded ?? new Date().toISOString();
  return {
    externalId: `abusech:urlhaus:${body.id}`,
    indicatorType: "url",
    indicatorValue: body.url,
    claimType: "reputation_assertion",
    claimSummary: `URLhaus: ${body.threat ?? "malware"} (${body.url_status ?? "unknown"}) — ${body.host ?? ""}`.trim(),
    sourceConfidence: body.url_status === "online" ? 0.85 : 0.65,
    observedAt,
    assertedAt: observedAt,
    signal: "supporting",
    hints: { tags: [...(body.tags ?? []), "urlhaus"] },
  };
}

function threatFoxToClaim(
  type: IndicatorType,
  value: string,
  row: ThreatFoxIoc
): NormalizedClaim | null {
  const observedAt = row.last_seen_utc ?? row.first_seen_utc ?? new Date().toISOString();
  const malware = row.malware_printable || row.malware || "unknown malware";
  return {
    externalId: `abusech:threatfox:${row.id}`,
    indicatorType: type,
    indicatorValue: value,
    claimType: "malware_association",
    claimSummary: `ThreatFox: ${row.threat_type} · ${malware} (confidence ${row.confidence_level}%)`,
    sourceConfidence: Math.min(0.95, row.confidence_level / 100),
    observedAt,
    assertedAt: observedAt,
    signal: "supporting",
    hints: {
      tags: [...(row.tags ?? []), "threatfox", row.threat_type],
    },
  };
}

function malwareBazaarToClaim(
  type: IndicatorType,
  value: string,
  row: NonNullable<MalwareBazaarResponse["data"]>[number]
): NormalizedClaim {
  const observedAt = row.first_seen ?? new Date().toISOString();
  const signature = row.signature ?? "unknown";
  const fileName = row.file_name ?? row.file_type ?? "sample";
  return {
    externalId: `abusech:malwarebazaar:${row.sha256_hash}`,
    indicatorType: type,
    indicatorValue: value,
    claimType: "sandbox_detonation",
    claimSummary: `MalwareBazaar: ${signature} (${fileName})`,
    sourceConfidence: 0.8,
    observedAt,
    assertedAt: observedAt,
    signal: "supporting",
    hints: {
      tags: [...(row.tags ?? []), "malwarebazaar", signature],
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
        indicatorValue: REF.pdfLureUrl,
        claimType: "reputation_assertion",
        claimSummary: "URLhaus: malware_download (online) — secure.eicar.org",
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
        claimSummary: "URLhaus: malware_download (online) — example.com",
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

function lookupFixture(type: IndicatorType, value: string): AdapterResult {
  const now = new Date().toISOString();
  if (isHashIndicatorType(type)) {
    return {
      claims: [
        {
          externalId: "abusech:fixture:mb-1",
          indicatorType: type,
          indicatorValue: value,
          claimType: "sandbox_detonation",
          claimSummary: "MalwareBazaar: Emotet (invoice.doc)",
          sourceConfidence: 0.8,
          observedAt: now,
          assertedAt: now,
          signal: "supporting",
          hints: { tags: ["malwarebazaar", "emotet"] },
        },
      ],
      newestObservedAt: now,
    };
  }
  if (type === "url") {
    return {
      claims: [
        {
          externalId: "abusech:fixture:url-lookup",
          indicatorType: "url",
          indicatorValue: value,
          claimType: "reputation_assertion",
          claimSummary: "URLhaus: malware_download (online)",
          sourceConfidence: 0.8,
          observedAt: now,
          assertedAt: now,
          signal: "supporting",
          hints: { tags: ["urlhaus"] },
        },
      ],
      newestObservedAt: now,
    };
  }
  return {
    claims: [
      {
        externalId: "abusech:fixture:tf-1",
        indicatorType: type,
        indicatorValue: value,
        claimType: "malware_association",
        claimSummary: "ThreatFox: botnet_cc · QakBot (confidence 75%)",
        sourceConfidence: 0.75,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: { tags: ["threatfox", "qakbot"] },
      },
    ],
    newestObservedAt: now,
  };
}
