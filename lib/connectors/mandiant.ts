// Mandiant Threat Intelligence adapter — commercial CTI feed with rich
// attribution (threat actor groups + campaigns + confidence scores). The
// public Mandiant Advantage API uses OAuth2 client-credentials, but for the
// adapter shape we model the result of a successful token exchange + a
// subsequent /v4/indicator pull. Production swaps in a real OAuth client.

import type { IndicatorType } from "../types";
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

const MANDIANT_BASE = "https://api.intelligence.mandiant.com";

interface MandiantConfig {
  clientId?: string;
  clientSecret?: string;
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
}

interface MandiantIndicatorPage {
  indicators: MandiantIndicator[];
  /** Cursor for the next page — Mandiant returns this as `next`. */
  next?: string;
  /** Legacy alias some fixtures used. */
  next_page_token?: string;
  indicator?: MandiantIndicator;
}

interface MandiantIndicator {
  id: string;
  type: "ipv4" | "fqdn" | "url" | "md5" | "sha256";
  value: string;
  first_seen: string;
  last_seen: string;
  mscore: number;
  associated_actors?: Array<{ id: string; name: string }>;
  attack_patterns?: Array<{ id: string; mitre_id: string }>;
}

const MANDIANT_TYPE_MAP: Record<MandiantIndicator["type"], NormalizedClaim["indicatorType"]> = {
  ipv4: "ip",
  fqdn: "domain",
  url: "url",
  md5: "hash_md5",
  sha256: "hash_sha256",
};

export const mandiantAdapter: Adapter = {
  descriptor: {
    kind: "mandiant",
    vendor: "Mandiant (Google Cloud)",
    displayName: "Mandiant Threat Intelligence",
    defaultPollIntervalMinutes: 15,
    authFields: [
      {
        key: "clientId",
        label: "Client ID",
        kind: "text",
        helper: "OAuth2 client ID issued via the Mandiant Advantage portal.",
      },
      {
        key: "clientSecret",
        label: "Client secret",
        kind: "secret",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as MandiantConfig;

    if (!cfg.clientId || !cfg.clientSecret) {
      return fixtureResult();
    }

    if (cfg.enrichmentMode === "lookup" && cfg.lookupValue && cfg.lookupType) {
      return pullIndicatorLookup(cfg, ctx);
    }

    return pullIndicatorFeed(cfg, ctx);
  },
};

async function pullIndicatorLookup(
  cfg: MandiantConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const accessToken = await exchangeMandiantToken(cfg, http, ctx.signal);
  const value = cfg.lookupValue!.trim();
  const params = new URLSearchParams();
  params.set("value", value);

  const res = await http(`${MANDIANT_BASE}/v4/indicator?${params}`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: "application/json",
    },
    signal: ctx.signal,
  });

  if (res.status === 404) {
    return { claims: [], newestObservedAt: undefined };
  }
  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "Mandiant rejected the request");
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Mandiant rate limit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `Mandiant ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `Mandiant ${res.status}`);
  }

  const body = (await res.json()) as MandiantIndicatorPage;
  const indicators = body.indicators ?? (body.indicator ? [body.indicator] : []);
  const claims = indicators
    .map((ind) => claimFromMandiantIndicator(ind))
    .filter((c): c is NormalizedClaim => c != null);

  const newest = claims.reduce((max, c) => Math.max(max, new Date(c.observedAt).getTime()), 0);

  return {
    claims,
    newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
  };
}

async function pullIndicatorFeed(
  cfg: MandiantConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const accessToken = await exchangeMandiantToken(cfg, http, ctx.signal);

  const claims: NormalizedClaim[] = [];
  let newest = 0;
  let pages = 0;
  const maxPages = 50;

  const firstParams = new URLSearchParams();
  firstParams.set("limit", "200");
  if (ctx.lastPullAt) {
    firstParams.set(
      "start_epoch",
      String(Math.floor(new Date(ctx.lastPullAt).getTime() / 1000))
    );
  }

  let nextCursor: string | null = null;

  for (;;) {
    if (pages >= maxPages) break;
    pages += 1;
    // Mandiant: when using `next`, no other parameters should be included.
    // Some responses return a full URL; others return an opaque cursor token.
    const url =
      nextCursor == null
        ? `${MANDIANT_BASE}/v4/indicator?${firstParams}`
        : nextCursor.startsWith("http://") || nextCursor.startsWith("https://")
          ? nextCursor
          : `${MANDIANT_BASE}/v4/indicator?${new URLSearchParams({ next: nextCursor })}`;

    const res = await http(url, {
      headers: {
        authorization: `Bearer ${accessToken}`,
        accept: "application/json",
      },
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "Mandiant rejected the request");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "Mandiant rate limit", retry);
    }
    if (res.status >= 500) {
      throw new AdapterError("transient", `Mandiant ${res.status}`);
    }
    if (!res.ok) {
      throw new AdapterError("permanent", `Mandiant ${res.status}`);
    }

    const page = (await res.json()) as MandiantIndicatorPage;
    for (const ind of page.indicators ?? []) {
      const claim = claimFromMandiantIndicator(ind);
      if (!claim) continue;
      const t = new Date(claim.observedAt).getTime();
      if (t > newest) newest = t;
      claims.push(claim);
    }

    nextCursor = (page.next ?? page.next_page_token)?.trim() || null;
    if (!nextCursor) break;
  }

  if (nextCursor) {
    throw new AdapterError(
      "transient",
      `Mandiant indicator feed truncated after ${maxPages} pages — retry later to continue`
    );
  }

  return {
    claims,
    newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
  };
}

async function exchangeMandiantToken(
  cfg: MandiantConfig,
  http: typeof fetch,
  signal?: AbortSignal
): Promise<string> {
  const tokenRes = await http(`${MANDIANT_BASE}/token`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: `grant_type=client_credentials&client_id=${encodeURIComponent(
      cfg.clientId!
    )}&client_secret=${encodeURIComponent(cfg.clientSecret!)}`,
    signal,
  });
  if (tokenRes.status === 401 || tokenRes.status === 403) {
    throw new AdapterError("auth", "Mandiant rejected the client credentials");
  }
  if (!tokenRes.ok) {
    throw new AdapterError("transient", `Mandiant token endpoint ${tokenRes.status}`);
  }
  const { access_token } = (await tokenRes.json()) as { access_token: string };
  return access_token;
}

function claimFromMandiantIndicator(ind: MandiantIndicator): NormalizedClaim | null {
  const indicatorType = MANDIANT_TYPE_MAP[ind.type];
  if (!indicatorType) return null;
  const observedAt = ind.last_seen || ind.first_seen;

  return {
    externalId: `mandiant:${ind.id}`,
    indicatorType,
    indicatorValue: ind.value,
    claimType: "reputation_assertion",
    claimSummary:
      ind.mscore >= 80
        ? `Mandiant: mscore ${ind.mscore} — high confidence malicious`
        : `Mandiant: mscore ${ind.mscore}`,
    sourceConfidence: Math.max(0, Math.min(1, ind.mscore / 100)),
    observedAt,
    assertedAt: observedAt,
    signal: ind.mscore >= 50 ? "supporting" : "neutral",
    hints: {
      tags: (ind.associated_actors ?? []).map((a) => `actor:${a.name}`),
      mitreTechniques: (ind.attack_patterns ?? []).map((p) => p.mitre_id),
    },
  };
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "mandiant:fixture:apt29-ip",
        indicatorType: "ip",
        indicatorValue: "185.220.101.42",
        claimType: "reputation_assertion",
        claimSummary: "Mandiant: mscore 92 — high confidence malicious",
        sourceConfidence: 0.92,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: {
          tags: ["actor:APT29"],
          mitreTechniques: ["T1071.001", "T1573.002"],
        },
      },
    ],
    newestObservedAt: now,
  };
}
