// MISP adapter — open-source threat-sharing platform, self-hosted by each
// tenant (or shared with a sector ISAC). Auth is a single API key header.
// Returns Event objects, each containing N Attribute rows (the actual IoCs).

import type { IndicatorType } from "../types";
import type {
  Adapter,
  AdapterContext,
  AdapterResult,
  NormalizedClaim,
} from "./types";
import { AdapterError } from "./types";

interface MispConfig {
  baseUrl?: string;
  apiKey?: string;
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
}

interface MispRestSearchResponse {
  response: Array<{
    Event: MispEvent;
  }>;
}

interface MispEvent {
  id: string;
  info: string;
  date: string;
  publish_timestamp: string;
  Orgc: { name: string };
  Tag?: Array<{ name: string }>;
  Attribute: MispAttribute[];
  Galaxy?: Array<{
    name: string;
    GalaxyCluster?: Array<{ value: string; meta?: { mitre_attack_pattern_id?: string[] } }>;
  }>;
}

interface MispAttribute {
  id: string;
  type: string;
  category: string;
  value: string;
  to_ids: boolean;
  timestamp: string;
  comment?: string;
}

const MISP_TYPE_MAP: Record<string, NormalizedClaim["indicatorType"]> = {
  "ip-src": "ip",
  "ip-dst": "ip",
  domain: "domain",
  hostname: "domain",
  url: "url",
  md5: "hash_md5",
  sha256: "hash_sha256",
  email: "email",
  "email-src": "email",
  "email-dst": "email",
};

/** Epoch seconds → ISO. Malformed values fall back so one bad attr can't kill the batch. */
export function mispAttributeObservedAt(
  timestamp: string | undefined,
  event: Pick<MispEvent, "date" | "publish_timestamp">
): string {
  const epoch = Number(timestamp);
  if (Number.isFinite(epoch) && epoch > 0) {
    const fromAttr = new Date(epoch * 1000);
    if (!Number.isNaN(fromAttr.getTime())) return fromAttr.toISOString();
  }
  const publishEpoch = Number(event.publish_timestamp);
  if (Number.isFinite(publishEpoch) && publishEpoch > 0) {
    const fromPublish = new Date(publishEpoch * 1000);
    if (!Number.isNaN(fromPublish.getTime())) return fromPublish.toISOString();
  }
  if (event.date) {
    const fromDate = new Date(event.date);
    if (!Number.isNaN(fromDate.getTime())) return fromDate.toISOString();
  }
  return new Date().toISOString();
}

export const mispAdapter: Adapter = {
  descriptor: {
    kind: "misp",
    vendor: "MISP Project",
    displayName: "MISP",
    defaultPollIntervalMinutes: 20,
    authFields: [
      {
        key: "baseUrl",
        label: "MISP base URL",
        kind: "text",
        helper:
          "Your MISP instance URL (e.g. https://misp.example.com). Per-tenant — different from other adapters where the vendor hosts.",
      },
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper: "Found under your MISP profile → Auth keys.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const cfg = ctx.config as MispConfig;
    if (!cfg.baseUrl || !cfg.apiKey) {
      return fixtureResult();
    }

    if (cfg.enrichmentMode === "lookup" && cfg.lookupValue) {
      return pullAttributeLookup(cfg, ctx);
    }

    return pullPublishedEvents(cfg, ctx);
  },
};

async function pullAttributeLookup(
  cfg: MispConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const body: Record<string, unknown> = {
    returnFormat: "json",
    limit: 20,
    published: true,
    includeContext: true,
    value: cfg.lookupValue!.trim(),
  };

  return executeMispSearch(cfg, ctx, body);
}

async function pullPublishedEvents(
  cfg: MispConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const body: Record<string, unknown> = {
    returnFormat: "json",
    limit: 50,
    published: true,
    includeContext: true,
  };
  if (ctx.lastPullAt) {
    body.timestamp = Math.floor(new Date(ctx.lastPullAt).getTime() / 1000);
  }

  return executeMispSearch(cfg, ctx, body);
}

async function executeMispSearch(
  cfg: MispConfig,
  ctx: AdapterContext,
  body: Record<string, unknown>
): Promise<AdapterResult> {
  const http = ctx.fetch ?? fetch;
  const res = await http(`${cfg.baseUrl!.replace(/\/$/, "")}/events/restSearch`, {
    method: "POST",
    headers: {
      Authorization: cfg.apiKey!,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: ctx.signal,
  });

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "MISP rejected the API key");
  }
  if (res.status === 429) {
    throw new AdapterError("rate_limit", "MISP rate limit");
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `MISP ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `MISP ${res.status}`);
  }

  const payload = (await res.json()) as MispRestSearchResponse;
  const claims: NormalizedClaim[] = [];
  let newest = 0;

  for (const wrapper of payload.response ?? []) {
    const event = wrapper.Event;
    const eventTags = (event.Tag ?? []).map((t) => t.name);
    const techniques: string[] = [];
    for (const galaxy of event.Galaxy ?? []) {
      for (const cluster of galaxy.GalaxyCluster ?? []) {
        for (const id of cluster.meta?.mitre_attack_pattern_id ?? []) techniques.push(id);
      }
    }

    for (const attr of event.Attribute ?? []) {
      const indicatorType = MISP_TYPE_MAP[attr.type];
      if (!indicatorType) continue;

      const observedAt = mispAttributeObservedAt(attr.timestamp, event);
      const t = new Date(observedAt).getTime();
      if (Number.isFinite(t) && t > newest) newest = t;

      claims.push({
        externalId: `misp:${event.id}:${attr.id}`,
        indicatorType,
        indicatorValue: attr.value,
        claimType: "reputation_assertion",
        claimSummary: `MISP: ${event.info} (from ${event.Orgc.name})`,
        sourceConfidence: attr.to_ids ? 0.75 : 0.4,
        observedAt,
        assertedAt: observedAt,
        signal: attr.to_ids ? "supporting" : "neutral",
        hints: {
          tags: eventTags,
          mitreTechniques: techniques,
        },
      });
    }
  }

  return {
    claims,
    newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
  };
}

function fixtureResult(): AdapterResult {
  const now = new Date().toISOString();
  return {
    claims: [
      {
        externalId: "misp:fixture:event-42:attr-100",
        indicatorType: "ip",
        indicatorValue: "45.155.205.18",
        claimType: "reputation_assertion",
        claimSummary: "MISP: Volt Typhoon infrastructure (from Sector ISAC)",
        sourceConfidence: 0.75,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: {
          tags: ["tlp:amber", "volt-typhoon"],
          mitreTechniques: ["T1021.001"],
        },
      },
    ],
    newestObservedAt: now,
  };
}
