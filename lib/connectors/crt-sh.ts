// crt.sh adapter — keyless Certificate Transparency lookup. Surfaces the CT
// footprint of a domain and, more usefully, the sibling hostnames that appear on
// its certificates — a cheap pivot into related infrastructure.

import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const CRT_SH_BASE = "https://crt.sh";
const MAX_SIBLINGS = 12;
// crt.sh has no server-side row limit for wildcard/shared-cert domains and can
// return tens of thousands of rows. Bail before the full JSON.parse if the
// response is unreasonably large, and cap the parsed row count either way so
// downstream processing stays bounded.
const MAX_RESPONSE_BYTES = 5_000_000;
const MAX_ROWS = 500;

interface CrtShConfig {
  lookupValue?: string;
  lookupType?: IndicatorType;
}

interface CrtShEntry {
  issuer_name?: string;
  common_name?: string;
  name_value?: string;
}

/** "C=US, O=Let's Encrypt, CN=R3" → "Let's Encrypt". */
function shortIssuer(issuer: string | undefined): string | null {
  if (!issuer) return null;
  const org = issuer.match(/O=([^,]+)/)?.[1]?.trim();
  return org || issuer.split(",")[0]?.trim() || null;
}

/** Distinct sibling hostnames under the domain's apex, minus the subject itself. */
function collectSiblings(entries: CrtShEntry[], domain: string): string[] {
  const apex = domain.split(".").slice(-2).join(".");
  const seen = new Set<string>();
  const siblings: string[] = [];
  for (const entry of entries) {
    const names = `${entry.name_value ?? ""}\n${entry.common_name ?? ""}`.split("\n");
    for (const raw of names) {
      const host = raw.trim().toLowerCase().replace(/^\*\./, "");
      if (!host || host === domain) continue;
      if (host !== apex && !host.endsWith(`.${apex}`)) continue;
      if (seen.has(host)) continue;
      seen.add(host);
      siblings.push(host);
      if (siblings.length >= MAX_SIBLINGS) return siblings;
    }
  }
  return siblings;
}

export const crtShAdapter: Adapter = {
  descriptor: {
    kind: "crt_sh",
    vendor: "crt.sh",
    displayName: "crt.sh (certificate transparency)",
    pullOutput: "claims",
    authFields: [], // keyless — crt.sh needs no credentials
    defaultPollIntervalMinutes: 1440,
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as CrtShConfig;
    const value = config.lookupValue?.trim().toLowerCase();
    if (!value || config.lookupType !== "domain") {
      return { claims: [] };
    }

    const doFetch = ctx.fetch ?? fetch;
    const cached = await withVendorEnrichmentCache({
      lastFetchedByTenantId: ctx.tenantId,
      kind: "crt_sh",
      indicatorType: "domain",
      indicatorValue: value,
      pullConfig: {},
      bypassCache: ctx.bypassVendorCache,
      fetch: async () => ({ claims: await fetchCrtShClaim(value, doFetch, ctx.signal) }),
    });

    return {
      claims: cached.claims,
      newestObservedAt: cached.claims[0]?.observedAt,
      ...(cached.fromCache ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() } : {}),
    };
  },
};

async function fetchCrtShClaim(
  value: string,
  doFetch: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  let res: Response;
  try {
    res = await doFetch(`${CRT_SH_BASE}/?q=${encodeURIComponent(value)}&output=json`, {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    throw new AdapterError(
      "transient",
      `crt.sh request failed: ${err instanceof Error ? err.message : "network error"}`
    );
  }
  if (!res.ok) throw new AdapterError("transient", `crt.sh returned ${res.status}`);

  let text: string;
  try {
    text = await res.text();
  } catch {
    return [];
  }
  if (text.length > MAX_RESPONSE_BYTES) return [];

  let entries: CrtShEntry[];
  try {
    const parsed = JSON.parse(text);
    entries = Array.isArray(parsed) ? (parsed as CrtShEntry[]).slice(0, MAX_ROWS) : [];
  } catch {
    // crt.sh occasionally returns non-JSON (HTML error / empty) — treat as no data.
    return [];
  }
  if (entries.length === 0) return [];

  const issuer = shortIssuer(entries.find((e) => e.issuer_name)?.issuer_name);
  const siblings = collectSiblings(entries, value);
  const now = new Date().toISOString();

  const summary = [
    `${entries.length} certificate${entries.length === 1 ? "" : "s"} in CT logs`,
    issuer ? `issued by ${issuer}` : null,
    siblings.length ? `${siblings.length} related hostname${siblings.length === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const claim: NormalizedClaim = {
    externalId: `crtsh:${value}:certificates`,
    indicatorType: "domain",
    indicatorValue: value,
    claimType: "tls_observation",
    claimSummary: summary,
    sourceConfidence: 0.3,
    observedAt: now,
    assertedAt: now,
    signal: "neutral", // CT presence is descriptive context, not a malicious signal
    ...(siblings.length
      ? {
          hints: {
            associatedIndicators: siblings.map((host) => ({
              type: "domain" as IndicatorType,
              value: host,
              relation: "shared certificate",
            })),
          },
        }
      : {}),
  };

  return [claim];
}
