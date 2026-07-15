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

import type { IndicatorType } from "../types";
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
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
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

    if (cfg.enrichmentMode === "lookup" && cfg.lookupValue && cfg.lookupType) {
      return pullIndicatorGeneral(cfg, ctx);
    }

    return pullSubscribedPulses(cfg, ctx);
  },
};

async function pullSubscribedPulses(cfg: OtxConfig, ctx: AdapterContext): Promise<AdapterResult> {
  const params = new URLSearchParams();
  if (ctx.lastPullAt) params.set("modified_since", ctx.lastPullAt);
  params.set("limit", "50");

  const http = ctx.fetch ?? fetch;
  const res = await http(`${OTX_BASE}/pulses/subscribed?${params}`, {
    headers: {
      "X-OTX-API-KEY": cfg.apiKey!,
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

  for (const pulse of body.results ?? []) {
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
}

const OTX_LOOKUP_TYPE: Partial<Record<IndicatorType, string>> = {
  ip: "IPv4",
  domain: "domain",
  url: "url",
  hash_md5: "file",
  hash_sha256: "file",
};

interface OtxPulseSummary {
  name: string;
  tags?: string[];
  malware_families?: Array<string | { id?: string; display_name?: string }>;
  attack_ids?: Array<string | { id?: string; display_name?: string; name?: string }>;
  adversary?: string;
}

interface OtxGeneralResponse {
  reputation?: number;
  false_positive?: unknown[];
  pulse_info?: {
    count?: number;
    pulses?: OtxPulseSummary[];
  };
  validation?: Array<{ source: string; message: string }>;
  asn?: string;
  country_name?: string;
  city?: string;
}

async function pullIndicatorGeneral(
  cfg: OtxConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const otxType = OTX_LOOKUP_TYPE[cfg.lookupType!];
  if (!otxType) {
    return { claims: [], newestObservedAt: undefined };
  }

  const value = cfg.lookupValue!.trim();
  const http = ctx.fetch ?? fetch;
  const res = await http(
    `${OTX_BASE}/indicators/${otxType}/${encodeURIComponent(value)}/general`,
    {
      headers: {
        "X-OTX-API-KEY": cfg.apiKey!,
        accept: "application/json",
      },
      signal: ctx.signal,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "OTX rejected the API key");
  }
  if (res.status === 404) {
    return { claims: [], newestObservedAt: undefined };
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

  const body = (await res.json()) as OtxGeneralResponse;
  const pulseCount = body.pulse_info?.count ?? 0;
  const falsePositive = (body.false_positive?.length ?? 0) > 0;
  if (pulseCount === 0 && (body.reputation ?? 0) === 0 && !falsePositive) {
    return { claims: [], newestObservedAt: undefined };
  }

  const pulses = body.pulse_info?.pulses ?? [];
  const pulseNames = pulses
    .slice(0, 3)
    .map((p) => p.name)
    .filter(Boolean);
  const tags = pulses.flatMap((p) => p.tags ?? []).slice(0, 8);
  const malwareFamilies = [
    ...new Set(pulses.flatMap((pulse) => otxMalwareFamilyNames(pulse.malware_families))),
  ].slice(0, 4);
  const mitreTechniques = [
    ...new Set(pulses.flatMap((pulse) => otxAttackIds(pulse.attack_ids))),
  ].slice(0, 6);
  const adversaries = [
    ...new Set(pulses.map((p) => p.adversary?.trim()).filter(Boolean) as string[]),
  ].slice(0, 2);
  const reputation = body.reputation ?? 0;
  const now = new Date().toISOString();

  // Strong malicious attestation: multiple independent community pulses, a named
  // malware family, or a named adversary. When present, a handful of community
  // false-positive flags are noise to note (kept in the summary), not grounds to
  // flip the whole claim to "argues against malicious". Without it, WannaCry
  // (50 pulses + Lazarus Group) was scored as exculpatory because a few FP flags
  // existed — halving its verdict via source-consensus dampening.
  const hasStrongMaliciousPulses =
    pulseCount >= 3 || malwareFamilies.length > 0 || adversaries.length > 0;

  const geoParts = [body.country_name, body.city, body.asn].filter(Boolean);
  const summaryParts = [
    `${pulseCount} community pulse${pulseCount === 1 ? "" : "s"}`,
    reputation > 0 ? `reputation ${reputation}` : undefined,
    malwareFamilies.length > 0 ? `malware: ${malwareFamilies.join(", ")}` : undefined,
    adversaries.length > 0 ? `adversary: ${adversaries.join(", ")}` : undefined,
    mitreTechniques.length > 0 ? `ATT&CK: ${mitreTechniques.join(", ")}` : undefined,
    pulseNames.length > 0 ? pulseNames.join("; ") : undefined,
    geoParts.length > 0 ? geoParts.join(" · ") : undefined,
    falsePositive ? "community false-positive flags" : undefined,
  ].filter(Boolean);

  const claim: NormalizedClaim = {
    externalId: `otx:lookup:${otxType}:${value}`,
    indicatorType: cfg.lookupType!,
    indicatorValue: value,
    claimType: "reputation_assertion",
    claimSummary: `OTX: ${summaryParts.join(" · ")}`,
    sourceConfidence: Math.min(0.9, 0.5 + pulseCount * 0.05),
    observedAt: now,
    assertedAt: now,
    signal: hasStrongMaliciousPulses
      ? "supporting"
      : falsePositive
        ? "contradicting"
        : pulseCount > 0 || reputation > 0
          ? "supporting"
          : "neutral",
    hints: {
      tags: [...new Set([...tags, ...malwareFamilies.map((name) => name.toLowerCase())])],
      mitreTechniques,
    },
  };

  return { claims: [claim], newestObservedAt: now };
}

function otxMalwareFamilyNames(
  families: OtxPulseSummary["malware_families"] | undefined
): string[] {
  return (families ?? [])
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (entry && typeof entry === "object") {
        return (entry.display_name ?? entry.id ?? "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

function otxAttackIds(attacks: OtxPulseSummary["attack_ids"] | undefined): string[] {
  return (attacks ?? [])
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (entry && typeof entry === "object") return (entry.id ?? "").trim();
      return "";
    })
    .filter(Boolean);
}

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
