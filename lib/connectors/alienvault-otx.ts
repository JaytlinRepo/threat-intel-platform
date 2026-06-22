// AlienVault OTX adapter — open community threat-sharing platform. OTX
// organises IoCs into "pulses" (analyst-curated collections); we fan a pulse
// out into one NormalizedClaim per indicator. Auth is a single header
// (X-OTX-API-KEY). Free tier is generous; no quota header.
//
// Demonstrates a third vendor shape:
//   - "Pulse" is the top-level object the API returns; each pulse has
//     N indicators. The adapter handles the 1-to-N expansion so downstream
//     code only sees NormalizedClaim.
//   - Pulse name + author become the claim summary so the analyst sees who
//     in the community attributed this.

import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";
import { REF } from "../reference-iocs";

const OTX_BASE = "https://otx.alienvault.com/api/v1";

interface OtxConfig {
  apiKey?: string;
}

interface OtxSubscribedResponse {
  results: OtxPulse[];
  next?: string;
}

interface OtxPulse {
  id: string;
  name: string;
  description?: string;
  created: string;
  modified: string;
  author_name: string;
  tags: string[];
  indicators: OtxIndicator[];
  attack_ids?: Array<{ id: string }>;
}

interface OtxIndicator {
  id: number;
  indicator: string;
  type:
    | "IPv4"
    | "IPv6"
    | "domain"
    | "hostname"
    | "URL"
    | "FileHash-MD5"
    | "FileHash-SHA256";
  created: string;
}

const OTX_TYPE_MAP: Partial<Record<OtxIndicator["type"], NormalizedClaim["indicatorType"]>> = {
  IPv4: "ip",
  domain: "domain",
  hostname: "domain",
  URL: "url",
  "FileHash-MD5": "hash_md5",
  "FileHash-SHA256": "hash_sha256",
};

export const alienvaultOtxAdapter: Adapter = {
  descriptor: {
    kind: "alienvault_otx",
    vendor: "AlienVault (AT&T Cybersecurity)",
    displayName: "AlienVault OTX",
    defaultPollIntervalMinutes: 60,
    authFields: [
      {
        key: "apiKey",
        label: "OTX API key",
        kind: "secret",
        helper:
          "Generate under your OTX account → settings. Free tier is sufficient for most workloads.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as OtxConfig;
    if (!cfg.apiKey) {
      return fixtureResult();
    }

    const params = new URLSearchParams();
    if (ctx.lastPullAt) params.set("modified_since", ctx.lastPullAt);
    params.set("limit", "50");

    const res = await fetch(`${OTX_BASE}/pulses/subscribed?${params}`, {
      headers: {
        "X-OTX-API-KEY": cfg.apiKey,
        accept: "application/json",
      },
      signal: ctx.signal,
    });

    if (res.status === 401 || res.status === 403) {
      throw new AdapterError("auth", "OTX rejected the API key");
    }
    if (res.status === 429) {
      const retry = Number(res.headers.get("retry-after") ?? "60");
      throw new AdapterError("rate_limit", "OTX rate limit", retry);
    }
    if (res.status >= 500) {
      throw new AdapterError("transient", `OTX ${res.status}`);
    }
    if (!res.ok) {
      throw new AdapterError("permanent", `OTX ${res.status}`);
    }

    const body = (await res.json()) as OtxSubscribedResponse;
    const claims: NormalizedClaim[] = [];
    let newest = 0;

    // Fan out: one pulse → N claims, one per indicator. Each carries the
    // pulse-level metadata (author, tags, attack IDs) on hints so we don't
    // lose the curation context.
    for (const pulse of body.results) {
      const pulseAttack = (pulse.attack_ids ?? []).map((a) => a.id);
      for (const ind of pulse.indicators) {
        const indicatorType = OTX_TYPE_MAP[ind.type];
        if (!indicatorType) continue;
        const observedAt = ind.created || pulse.modified;
        const t = new Date(observedAt).getTime();
        if (t > newest) newest = t;

        claims.push({
          externalId: `otx:${pulse.id}:${ind.id}`,
          indicatorType,
          indicatorValue: ind.indicator,
          claimType: "reputation_assertion",
          claimSummary: `OTX: ${pulse.name} (by ${pulse.author_name})`,
          // OTX doesn't expose per-indicator confidence; pulse-level
          // curation is treated as moderate confidence. Per-tenant
          // reliability eventually overrides this.
          sourceConfidence: 0.65,
          observedAt,
          assertedAt: observedAt,
          signal: "supporting",
          hints: {
            tags: pulse.tags ?? [],
            mitreTechniques: pulseAttack,
          },
        });
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
    };
  },
};

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "otx:fixture:pulse-1:ind-1",
        indicatorType: "domain",
        indicatorValue: REF.nobeliumPhishDomain,
        claimType: "reputation_assertion",
        claimSummary: "OTX: Q4 NOBELIUM phishing infrastructure (by community)",
        sourceConfidence: 0.65,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: {
          tags: ["phishing", "typosquat", "nobelium"],
          mitreTechniques: ["T1566.002"],
        },
      },
    ],
    newestObservedAt: now,
  };
}
