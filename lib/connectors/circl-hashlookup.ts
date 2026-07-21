// CIRCL hashlookup adapter — keyless known-good file-hash reference. Wraps
// CIRCL's public hashlookup service (https://hashlookup.circl.lu), which
// aggregates NIST NSRL plus Windows/Linux distribution hash sets.
//
// SEMANTICS (deliberate, and narrower than "allowlist"):
//   - A HIT is a KNOWN-GOOD reference, not a benign verdict on its own. It emits
//     a `contradicting` reputation claim so a recognized-benign file scores down
//     and skips the hash-critical floor (the scorer already gates that on any
//     contradicting stance). It does NOT hard-zero the score: a hash with real
//     malicious AV consensus still carries that evidence — known-good software
//     is sometimes weaponized, and signed malware exists.
//   - A MISS (404) is SILENCE, never a benign signal — absence from a known-good
//     set says nothing.
//   - CIRCL's own known-malicious flag (or trust 0) SUPPRESSES the benign claim:
//     we never assert "known good" over CIRCL's own bad verdict. Below the trust
//     floor we also stay silent rather than weakly neutralize a malicious floor.
//   - This is NOT "Microsoft signed": Authenticode signing hashes PE sections,
//     not the flat file SHA256 pasted into Lookup. We only claim "known-good
//     software reference (NSRL / …)", never a code-signing assertion.

import { isHashIndicatorType } from "../scoring-hash";
import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { withVendorEnrichmentCache } from "../enrichment/cache";

const CIRCL_BASE = "https://hashlookup.circl.lu";

/** Substring pinned into the claim summary so downstream (pills / brief) can
 *  recognize a CIRCL known-good reference without re-parsing the payload. */
export const CIRCL_KNOWN_GOOD_MARKER = "known-good software reference";

/** CIRCL `hashlookup:trust` runs 0..100 (higher = more likely legitimate). Below
 *  this we stay silent: a weakly-trusted record shouldn't neutralize a malicious
 *  hash's critical floor. Records with no trust field (older NSRL rows) are
 *  treated as trusted — NSRL presence is itself a strong known-good signal. */
const CIRCL_TRUST_FLOOR = 50;

interface CirclConfig {
  lookupValue?: string;
  lookupType?: IndicatorType;
}

/** CIRCL returns a loosely-typed JSON object; we read a few known fields best-effort. */
interface CirclHashRecord {
  FileName?: string;
  KnownMalicious?: unknown;
  source?: unknown;
  ["hashlookup:trust"]?: unknown;
  [key: string]: unknown;
}

function toFiniteNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** CIRCL's `KnownMalicious` is present-and-non-empty when the record is flagged
 *  bad (a list/string of sources, or a truthy flag). An EMPTY list/string/object
 *  is CIRCL saying "no malicious sources" — that must NOT suppress a known-good
 *  hit, so treat only a non-empty / truthy value as a malicious flag. */
function isKnownMaliciousFlag(v: unknown): boolean {
  if (v === undefined || v === null || v === false || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "number") return v !== 0;
  if (typeof v === "object") return Object.keys(v).length > 0;
  return true; // truthy string / boolean true
}

/** Best-effort short label of which known-good sets recognized the hash. */
function sourcesLabel(body: CirclHashRecord): string | null {
  const raw = body.source;
  if (typeof raw === "string" && raw.trim()) {
    // CIRCL sometimes packs several sources into one comma/pipe-joined string.
    const parts = raw
      .split(/[|,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (parts.length) return parts.join(" · ");
  }
  if (Array.isArray(raw)) {
    const parts = raw.map((s) => String(s).trim()).filter(Boolean).slice(0, 3);
    if (parts.length) return parts.join(" · ");
  }
  return null;
}

export const circlHashlookupAdapter: Adapter = {
  descriptor: {
    kind: "circl_hashlookup",
    vendor: "CIRCL",
    displayName: "CIRCL hashlookup (NSRL known-good)",
    pullOutput: "claims",
    authFields: [], // keyless — CIRCL hashlookup needs no credentials
    defaultPollIntervalMinutes: 1440,
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as CirclConfig;
    const value = config.lookupValue?.trim().toLowerCase();
    const type = config.lookupType;
    if (!value || !type || !isHashIndicatorType(type)) {
      return { claims: [] };
    }
    const algo = type === "hash_sha256" ? "sha256" : "md5";

    const doFetch = ctx.fetch ?? fetch;
    const cached = await withVendorEnrichmentCache({
      lastFetchedByTenantId: ctx.tenantId,
      kind: "circl_hashlookup",
      indicatorType: type,
      indicatorValue: value,
      pullConfig: {},
      bypassCache: ctx.bypassVendorCache,
      fetch: async () => ({ claims: await fetchCirclClaim(value, type, algo, doFetch, ctx.signal) }),
    });

    return {
      claims: cached.claims,
      newestObservedAt: cached.claims[0]?.observedAt,
      ...(cached.fromCache ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() } : {}),
    };
  },
};

async function fetchCirclClaim(
  value: string,
  type: IndicatorType,
  algo: "sha256" | "md5",
  doFetch: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  let res: Response;
  try {
    res = await doFetch(`${CIRCL_BASE}/lookup/${algo}/${encodeURIComponent(value)}`, {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    throw new AdapterError(
      "transient",
      `CIRCL hashlookup request failed: ${err instanceof Error ? err.message : "network error"}`
    );
  }

  // 404 = hash not in any known-good set. That's a miss, not a benign verdict.
  if (res.status === 404) return [];
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "CIRCL hashlookup rate limit hit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `CIRCL hashlookup returned ${res.status}`);
  }
  if (!res.ok) return [];

  let body: CirclHashRecord;
  try {
    const parsed = await res.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    body = parsed as CirclHashRecord;
  } catch {
    return [];
  }

  const trust = toFiniteNumber(body["hashlookup:trust"]);
  // Never assert "known good" over CIRCL's own malicious verdict, and stay
  // silent for low-trust records rather than weakly cancel a malicious floor.
  if (isKnownMaliciousFlag(body.KnownMalicious)) return [];
  if (trust !== null && trust < CIRCL_TRUST_FLOOR) return [];

  const now = new Date().toISOString();
  const label = sourcesLabel(body);
  const fileName = typeof body.FileName === "string" ? body.FileName.trim() : "";
  const summary = [
    `CIRCL hashlookup: ${CIRCL_KNOWN_GOOD_MARKER}`,
    label ? `(${label})` : null,
    fileName ? `— ${fileName}` : null,
    trust !== null ? `· trust ${trust}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const claim: NormalizedClaim = {
    externalId: `circlhashlookup:${algo}:${value}`,
    indicatorType: type,
    indicatorValue: value,
    claimType: "reputation_assertion",
    claimSummary: summary,
    sourceConfidence: trust !== null ? Math.max(0.5, Math.min(1, trust / 100)) : 0.9,
    observedAt: now,
    assertedAt: now,
    signal: "contradicting", // known-good reference argues AGAINST malicious
    hints: { tags: ["known-good", "nsrl"] },
  };

  return [claim];
}
