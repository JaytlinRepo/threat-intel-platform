// RDAP adapter — keyless domain registration lookup (rdap.org bootstraps to the
// authoritative registry RDAP server). Surfaces domain age, the single highest-
// signal, cheapest phishing tell: a domain registered days ago that's being
// looked up is far more likely to be malicious than a 10-year-old one.

import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const RDAP_BASE = "https://rdap.org/domain";

interface RdapConfig {
  lookupValue?: string;
  lookupType?: IndicatorType;
}

interface RdapEvent {
  eventAction?: string;
  eventDate?: string;
}

interface RdapResponse {
  ldhName?: string;
  events?: RdapEvent[];
}

const DAY_MS = 86_400_000;

/** Registration → confidence + signal. Young domains carry a real supporting
 *  signal; older ones are descriptive context only. `whois_record` is weighted
 *  modestly in scoring, so this nudges rather than dominates the verdict. */
function ageAssessment(ageDays: number): {
  signal: NormalizedClaim["signal"];
  confidence: number;
  tag: string | null;
  descriptor: string;
} {
  if (ageDays <= 7) {
    return { signal: "supporting", confidence: 0.65, tag: "newly-registered", descriptor: "only" };
  }
  if (ageDays <= 30) {
    return { signal: "supporting", confidence: 0.4, tag: "recently-registered", descriptor: "just" };
  }
  if (ageDays <= 90) {
    return { signal: "neutral", confidence: 0.15, tag: null, descriptor: "" };
  }
  return { signal: "neutral", confidence: 0.1, tag: null, descriptor: "" };
}

function registrationDate(events: RdapEvent[] | undefined): string | null {
  const match = events?.find((e) => e.eventAction?.toLowerCase() === "registration");
  return match?.eventDate ?? null;
}

export const rdapAdapter: Adapter = {
  descriptor: {
    kind: "rdap",
    vendor: "RDAP",
    displayName: "RDAP (domain age)",
    pullOutput: "claims",
    authFields: [], // keyless — rdap.org needs no credentials
    defaultPollIntervalMinutes: 1440,
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as RdapConfig;
    const value = config.lookupValue?.trim().toLowerCase();
    if (!value || config.lookupType !== "domain") {
      return { claims: [] };
    }

    const doFetch = ctx.fetch ?? fetch;
    const cached = await withVendorEnrichmentCache({
      lastFetchedByTenantId: ctx.tenantId,
      kind: "rdap",
      indicatorType: "domain",
      indicatorValue: value,
      pullConfig: {},
      bypassCache: ctx.bypassVendorCache,
      fetch: async () => ({ claims: await fetchRdapClaim(value, doFetch, ctx.signal) }),
    });

    const newest = cached.claims[0]?.observedAt;
    return {
      claims: cached.claims,
      newestObservedAt: newest,
      ...(cached.fromCache ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() } : {}),
    };
  },
};

async function fetchRdapClaim(
  value: string,
  doFetch: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  let res: Response;
  try {
    res = await doFetch(`${RDAP_BASE}/${encodeURIComponent(value)}`, {
      headers: { Accept: "application/rdap+json" },
      signal,
    });
  } catch (err) {
    throw new AdapterError(
      "transient",
      `RDAP request failed: ${err instanceof Error ? err.message : "network error"}`
    );
  }

  // 404 = domain not found in RDAP (unsupported TLD / unregistered) — no data,
  // not an error.
  if (res.status === 404) return [];
  if (!res.ok) throw new AdapterError("transient", `RDAP returned ${res.status}`);

  const body = (await res.json()) as RdapResponse;
  const registered = registrationDate(body.events);
  if (!registered) return [];

  const registeredMs = Date.parse(registered);
  if (Number.isNaN(registeredMs)) return [];

  const now = Date.now();
  const ageDays = Math.max(0, Math.floor((now - registeredMs) / DAY_MS));
  const { signal: claimSignal, confidence, tag, descriptor } = ageAssessment(ageDays);
  const registeredIso = new Date(registeredMs).toISOString();
  const registeredDay = registeredIso.slice(0, 10);

  const summary =
    claimSignal === "supporting"
      ? `Domain registered ${registeredDay} — ${descriptor} ${ageDays} day${ageDays === 1 ? "" : "s"} old`
      : `Domain registered ${registeredDay} (${ageDays} days old)`;

  const claim: NormalizedClaim = {
    externalId: `rdap:${value}:registration`,
    indicatorType: "domain",
    indicatorValue: value,
    claimType: "whois_record",
    claimSummary: summary,
    sourceConfidence: confidence,
    observedAt: new Date(now).toISOString(),
    assertedAt: new Date(now).toISOString(),
    signal: claimSignal,
    ...(tag ? { hints: { tags: [tag] } } : {}),
  };

  return [claim];
}
