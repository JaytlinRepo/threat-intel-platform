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
import { isHashIndicatorType } from "../scoring-hash";
import { withVendorEnrichmentCache, readVendorEnrichmentCacheStale } from "../enrichment/cache";
import {
  buildAssociatedFileContextClaim,
  fetchOtxAssociatedFileHashes,
  lookupMalwareBazaarSignaturesForHashes,
  stampOtxAssociatedFilesProbe,
} from "../enrichment/associated-file-context";

const OTX_BASE = "https://otx.alienvault.com/api/v1";
// A subscribed pulse can carry thousands of indicators (e.g. a large IOC-sharing
// feed); cap per-pulse processing so one oversized pulse can't blow up pull time.
const MAX_INDICATORS_PER_PULSE = 500;
/** Per-attempt budget — outer enrichment timeout is ~20s so one retry fits. */
const OTX_ATTEMPT_TIMEOUT_MS = 9_000;
const OTX_RETRY_DELAY_MS = 300;

interface OtxConfig {
  apiKey?: string;
  lookupValue?: string;
  lookupType?: IndicatorType;
  enrichmentMode?: "lookup";
  /**
   * Optional MalwareBazaar / abuse.ch Auth-Key used only to label OTX-associated
   * file hashes. Context for associations UI — never turns into a scored claim.
   */
  associatedFileLabelApiKey?: string;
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
  IPv6: "ip",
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
  const http = ctx.fetch ?? fetch;
  const claims: NormalizedClaim[] = [];
  let newest = 0;

  const params = new URLSearchParams();
  if (ctx.lastPullAt) params.set("modified_since", ctx.lastPullAt);
  params.set("limit", "50");
  let nextUrl: string | null = `${OTX_BASE}/pulses/subscribed?${params}`;
  let pages = 0;
  const maxPages = 40;

  while (nextUrl && pages < maxPages) {
    pages += 1;
    const res = await http(nextUrl, {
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
    for (const pulse of body.results ?? []) {
      const pulseAttack = (pulse.attack_ids ?? []).map((a) => a.id);
      for (const ind of pulse.indicators.slice(0, MAX_INDICATORS_PER_PULSE)) {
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

    nextUrl = body.next?.trim() ? body.next : null;
  }

  if (nextUrl) {
    throw new AdapterError(
      "transient",
      `OTX subscribed feed truncated after ${maxPages} pages — retry later to continue`
    );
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

function otxLookupSection(type: IndicatorType, value: string): string | undefined {
  if (type === "ip") {
    return value.includes(":") ? "IPv6" : "IPv4";
  }
  return OTX_LOOKUP_TYPE[type];
}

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

// --- Pulse reading -----------------------------------------------------------
// OTX has NO maliciousness verdict; a "pulse" is an analyst-curated collection
// that *references* an IOC. Popular legitimate infrastructure (CAs, CDNs, cloud,
// resolvers) accumulates the MOST pulses precisely because it's ubiquitous — so
// pulse COUNT is a prevalence signal, not a verdict. Instead of counting, we read
// each pulse to see whether it actually attributes malicious activity to THIS
// indicator, and we honour OTX's own known-good `validation` flags.

const THREAT_PULSE_RE =
  /\b(c2|command[- ]and[- ]control|malware|botnet|ransomware|phishing|apt\d*|trojan|stealer|infostealer|backdoor|\brat\b|exploit|cobalt|beacon|loader|dropper|worm|spyware|keylogger|credential[- ]?(harvest|theft)|exfil|malicious)\b/i;

const BENIGN_PULSE_RE =
  /\b(whitelist|allowlist|legitimate|benign|false[- ]positive|\bcdn\b|sinkhole|scanner|research|top[- ]?(sites?|domains?)|alexa|tranco|majestic|popular)\b/i;

const KNOWN_GOOD_VALIDATION_RE =
  /\b(whitelist|false[- ]positive|known[- ]good|legitimate|alexa|tranco|majestic|cisco umbrella|top[- ]?(sites?|domains?|1m))\b/i;

function pulseText(p: OtxPulseSummary): string {
  return `${p.name ?? ""} ${(p.tags ?? []).join(" ")}`;
}

/** A pulse that actually attributes malicious activity to the indicator — a named
 *  malware family, a named adversary, an ATT&CK technique, or a malicious tag. */
function isThreatAttributionPulse(p: OtxPulseSummary): boolean {
  if ((p.malware_families?.length ?? 0) > 0) return true;
  if (p.adversary && p.adversary.trim().length > 0) return true;
  if ((p.attack_ids?.length ?? 0) > 0) return true;
  return THREAT_PULSE_RE.test(pulseText(p));
}

/** CONTRACT: stamped into the OTX claim summary whenever OTX carries a community
 *  false-positive flag (any pulse count), and matched back by the scoring layer
 *  (`hasStructuredThreatAttribution` in lib/scoring.ts) so an FP-flagged pulse's
 *  threat markers do NOT corroborate a weak vendor detection. Change the wording
 *  here → update that matcher in the same commit or FP suppression stops firing. */
export const OTX_FALSE_POSITIVE_MARKER = "community false-positive flags";

export interface OtxPulseAssessment {
  signal: NormalizedClaim["signal"];
  confidence: number;
  /** Short human note describing WHY, for the claim summary. */
  note: string | null;
}

/**
 * Read the pulses (+ OTX validation / reputation / FP flags) into an honest
 * signal. OTX is community context, not a detection-grade verdict, so "supporting"
 * requires real threat attribution and is capped low — the scoring layer's
 * detection-grade anchoring and consensus adjudicate the final verdict.
 */
export function assessOtxPulses(input: {
  pulses: OtxPulseSummary[];
  pulseCount: number;
  reputation: number;
  falsePositive: boolean;
  validation: Array<{ source: string; message: string }>;
  /** IOC type of the indicator being assessed. Threat attribution is a weak
   *  verdict ONLY for file hashes (see step 3b) — for shared-infrastructure
   *  types (ip/domain/url) pulse membership stays prevalence, not guilt. */
  indicatorType?: IndicatorType;
}): OtxPulseAssessment {
  // 1. OTX's own known-good flag wins — this is the signal that fixes CAs / CDNs /
  //    top domains being mislabelled by mere mentions.
  const knownGood = input.validation.some((v) =>
    KNOWN_GOOD_VALIDATION_RE.test(`${v.source} ${v.message}`)
  );
  if (knownGood) {
    return {
      signal: "contradicting",
      confidence: 0.6,
      note: "OTX lists this as a known-good / whitelisted indicator",
    };
  }

  const threatPulses = input.pulses.filter(isThreatAttributionPulse).length;
  const benignPulses = input.pulses.filter((p) => BENIGN_PULSE_RE.test(pulseText(p))).length;

  // 2. Community FP flags → argues benign.
  if (input.falsePositive && threatPulses === 0) {
    return { signal: "contradicting", confidence: 0.4, note: OTX_FALSE_POSITIVE_MARKER };
  }

  // 3. OTX's `reputation` score is its ONLY actual determination, and the only path
  //    that may argue malicious. It's sparse — usually 0/absent.
  if (input.reputation < 0) {
    return { signal: "supporting", confidence: 0.5, note: "negative OTX reputation" };
  }

  // 3b. FILE HASHES are the exception to "pulses are prevalence, not guilt". The
  //    shared-infrastructure trap (step 4) is an ip/domain/url problem: legit
  //    CAs/CDNs/resolvers get swept into malware pulses because malware *abuses*
  //    them. A file hash IS the artifact — a benign file's SHA256 is not listed
  //    in a campaign pulse. So for a hash, a pulse carrying STRUCTURED attribution
  //    (named malware family / adversary / ATT&CK technique — not a bare keyword)
  //    is a weak-but-real supporting signal. Capped low; VT/ThreatFox + consensus
  //    still render the actual verdict. An explicit community FP flag still wins.
  const isHash = input.indicatorType != null && isHashIndicatorType(input.indicatorType);
  const structuredThreatPulses = input.pulses.filter(
    (p) =>
      (p.malware_families?.length ?? 0) > 0 ||
      (p.attack_ids?.length ?? 0) > 0 ||
      (p.adversary != null && p.adversary.trim().length > 0)
  ).length;
  if (isHash && structuredThreatPulses > 0 && !input.falsePositive) {
    return {
      signal: "supporting",
      confidence: 0.5,
      note: `attributed to named threat activity in ${structuredThreatPulses} analyst pulse${structuredThreatPulses === 1 ? "" : "s"}`,
    };
  }

  // 4. Everything from pulses is ASSOCIATION, not a verdict. A threat-themed pulse
  //    tells us WHAT an IOC is linked to (→ tags + narrative), never WHETHER it is
  //    malicious — the same ambiguity that lists legitimate CAs / CDNs in malware
  //    pulses. So pulses are context (neutral); the maliciousness call belongs to
  //    sources that actually render one (VirusTotal, AbuseIPDB, ThreatFox) + consensus.
  if (threatPulses > 0) {
    return {
      signal: "neutral",
      confidence: 0.3,
      note: `linked to threat activity in ${threatPulses} community pulse${threatPulses === 1 ? "" : "s"} (context)`,
    };
  }
  if (benignPulses > 0) {
    return { signal: "neutral", confidence: 0.2, note: "referenced as context / benign infrastructure" };
  }
  if (input.pulseCount > 0) {
    return { signal: "neutral", confidence: 0.25, note: "mentioned in community pulses (context)" };
  }
  return { signal: "neutral", confidence: 0.15, note: null };
}

async function pullIndicatorGeneral(
  cfg: OtxConfig,
  ctx: AdapterContext
): Promise<AdapterResult> {
  const otxType = otxLookupSection(cfg.lookupType!, cfg.lookupValue!.trim());
  if (!otxType) {
    return { claims: [], newestObservedAt: undefined };
  }

  const value = cfg.lookupValue!.trim();
  const http = ctx.fetch ?? fetch;
  try {
    const cached = await withVendorEnrichmentCache({
      lastFetchedByTenantId: ctx.tenantId,
      kind: "alienvault_otx",
      indicatorType: cfg.lookupType!,
      indicatorValue: value,
      // Partition is kind-driven (`associated_files_v1`); empty config is fine.
      pullConfig: {},
      bypassCache: ctx.bypassVendorCache,
      fetch: async () => ({
        claims: await fetchOtxIndicatorClaim(otxType, value, cfg, http, ctx.signal),
      }),
    });

    // Older cache rows (pre associated-files) only have reputation — backfill
    // /malware on read so Assessment + pivots see hashes without a forced refresh.
    let claims = await ensureAssociatedFileClaims(cached.claims, {
      otxType,
      value,
      lookupType: cfg.lookupType!,
      apiKey: cfg.apiKey!,
      fetch: http,
      signal: ctx.signal,
    });

    claims = await attachAssociatedFileFamilyLabels(claims, {
      apiKey: cfg.associatedFileLabelApiKey,
      fetch: http,
      signal: ctx.signal,
    });
    claims = stampOtxAssociatedFilesProbe(claims);

    return {
      claims,
      newestObservedAt: claims[0]?.observedAt ?? cached.claims[0]?.observedAt,
      ...(cached.fromCache
        ? { fromCache: true, libraryFetchedAt: cached.fetchedAt?.toISOString() }
        : {}),
    };
  } catch (err) {
    if (ctx.signal?.aborted) throw err;
    const stale = await readVendorEnrichmentCacheStale({
      kind: "alienvault_otx",
      indicatorType: cfg.lookupType!,
      indicatorValue: value,
      pullConfig: {},
    });
    if (stale && stale.claims.length > 0) {
      let claims = await ensureAssociatedFileClaims(stale.claims, {
        otxType,
        value,
        lookupType: cfg.lookupType!,
        apiKey: cfg.apiKey!,
        fetch: http,
        signal: ctx.signal,
      });
      claims = await attachAssociatedFileFamilyLabels(claims, {
        apiKey: cfg.associatedFileLabelApiKey,
        fetch: http,
        signal: ctx.signal,
      });
      claims = stampOtxAssociatedFilesProbe(claims);
      return {
        claims,
        newestObservedAt: claims[0]?.observedAt ?? stale.claims[0]?.observedAt,
        fromCache: true,
        libraryFetchedAt: stale.fetchedAt.toISOString(),
      };
    }
    throw err;
  }
}

function isRetryableOtxFetchError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String(err.name) : "";
  const message = "message" in err ? String(err.message) : "";
  return (
    name === "AbortError" ||
    name === "TimeoutError" ||
    /aborted|timeout|network|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
      `${name} ${message}`
    )
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** One attempt with its own timeout, still cancelled if the outer lookup aborts. */
async function fetchOtxGeneralOnce(
  url: string,
  apiKey: string,
  http: typeof fetch,
  outerSignal: AbortSignal | undefined
): Promise<Response> {
  const attempt = new AbortController();
  const onOuterAbort = () => attempt.abort();
  outerSignal?.addEventListener("abort", onOuterAbort);
  if (outerSignal?.aborted) attempt.abort();
  const timer = setTimeout(() => attempt.abort(), OTX_ATTEMPT_TIMEOUT_MS);
  try {
    return await http(url, {
      headers: {
        "X-OTX-API-KEY": apiKey,
        accept: "application/json",
      },
      signal: attempt.signal,
    });
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener("abort", onOuterAbort);
  }
}

async function fetchOtxIndicatorClaim(
  otxType: string,
  value: string,
  cfg: OtxConfig,
  http: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  const url = `${OTX_BASE}/indicators/${otxType}/${encodeURIComponent(value)}/general`;
  // Kick /malware in parallel with /general — associations must not wait on pulse JSON.
  const associatedFilesPromise =
    cfg.lookupType && !isHashIndicatorType(cfg.lookupType)
      ? fetchOtxAssociatedFileHashes({
          otxType,
          value,
          apiKey: cfg.apiKey!,
          fetch: http,
          signal,
        })
      : Promise.resolve([]);

  let res: Response;
  try {
    res = await fetchOtxGeneralOnce(url, cfg.apiKey!, http, signal);
  } catch (err) {
    if (signal?.aborted || !isRetryableOtxFetchError(err)) throw err;
    await sleep(OTX_RETRY_DELAY_MS);
    if (signal?.aborted) throw err;
    res = await fetchOtxGeneralOnce(url, cfg.apiKey!, http, signal);
  }

  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "OTX rejected the API key");
  }
  if (res.status === 404) {
    await associatedFilesPromise.catch(() => undefined);
    return [];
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
  const now = new Date().toISOString();
  const claims: NormalizedClaim[] = [];

  const shouldEmitReputation =
    pulseCount > 0 || (body.reputation ?? 0) !== 0 || falsePositive;

  if (shouldEmitReputation) {
    const pulses = body.pulse_info?.pulses ?? [];
    const tags = pulses.flatMap((p) => p.tags ?? []).slice(0, 8);
    const malwareFamilies = [
      ...new Set(pulses.flatMap((pulse) => otxMalwareFamilyNames(pulse.malware_families))),
    ].slice(0, 4);
    const mitreTechniques = [
      ...new Set(pulses.flatMap((pulse) => otxAttackIds(pulse.attack_ids))),
    ].slice(0, 6);
    const adversaries = [...new Set(otxAdversaryNames(pulses))].slice(0, 2);
    const reputation = body.reputation ?? 0;

    // Read the pulses (not just count them) + OTX's own validation/reputation/FP
    // flags into an honest signal. OTX has no verdict; pulse membership is
    // prevalence, so "supporting" requires real threat attribution and is capped low.
    const assessment = assessOtxPulses({
      pulses,
      pulseCount,
      reputation,
      falsePositive,
      validation: body.validation ?? [],
      indicatorType: cfg.lookupType,
    });

    const geoParts = [body.country_name, body.city, body.asn].filter(Boolean);
    const summaryParts = [
      `${pulseCount} community pulse${pulseCount === 1 ? "" : "s"}`,
      reputation > 0 ? `reputation ${reputation}` : undefined,
      malwareFamilies.length > 0 ? `malware: ${malwareFamilies.join(", ")}` : undefined,
      adversaries.length > 0 ? `adversary: ${adversaries.join(", ")}` : undefined,
      mitreTechniques.length > 0 ? `ATT&CK: ${mitreTechniques.join(", ")}` : undefined,
      // Pulse *names* stay out of claimSummary — they are noisy community titles that
      // leak into assessment bullets. Structured markers above are enough for scoring
      // corroboration (malware / adversary / ATT&CK) and display.
      geoParts.length > 0 ? geoParts.join(" · ") : undefined,
      assessment.note ?? undefined,
      // Always surface a community FP flag, even on a neutral threat-linked row where
      // the assessment note describes the threat pulses instead. Without this the
      // scoring layer can't tell an FP-flagged pulse from a plain one and its markers
      // would wrongly corroborate a weak vendor detection. (OTX_FALSE_POSITIVE_MARKER)
      falsePositive && !(assessment.note === OTX_FALSE_POSITIVE_MARKER)
        ? OTX_FALSE_POSITIVE_MARKER
        : undefined,
    ].filter(Boolean);

    claims.push({
      externalId: `otx:lookup:${otxType}:${value}`,
      indicatorType: cfg.lookupType!,
      indicatorValue: value,
      claimType: "reputation_assertion",
      claimSummary: `OTX: ${summaryParts.join(" · ")}`,
      sourceConfidence: assessment.confidence,
      observedAt: now,
      assertedAt: now,
      signal: assessment.signal,
      hints: {
        tags: [...new Set([...tags, ...malwareFamilies.map((name) => name.toLowerCase())])],
        mitreTechniques,
      },
    });
  }

  // Associated file hashes are co-occurrence context (OTX /malware), not a
  // malice vote on this indicator. Land as weight-0 document_reference — even
  // when /general has nothing to say (no pulses / reputation).
  const files = await associatedFilesPromise;
  const fileClaim = buildAssociatedFileContextClaim({
    subjectType: cfg.lookupType!,
    subjectValue: value,
    files,
    externalIdPrefix: "otx:associated_files",
  });
  if (fileClaim) claims.push(fileClaim);

  return claims;
}

/**
 * Fill MalwareBazaar family labels onto an existing associated-files claim.
 * Still `document_reference` / neutral — associations UI only.
 */
async function ensureAssociatedFileClaims(
  claims: NormalizedClaim[],
  opts: {
    otxType: string;
    value: string;
    lookupType: IndicatorType;
    apiKey: string;
    fetch: typeof fetch;
    signal?: AbortSignal;
  }
): Promise<NormalizedClaim[]> {
  if (isHashIndicatorType(opts.lookupType)) return claims;
  const hasAssociated = claims.some(
    (c) =>
      c.claimType === "document_reference" &&
      c.externalId.startsWith("otx:associated_files:")
  );
  if (hasAssociated) return claims;

  const files = await fetchOtxAssociatedFileHashes({
    otxType: opts.otxType,
    value: opts.value,
    apiKey: opts.apiKey,
    fetch: opts.fetch,
    signal: opts.signal,
  });
  const fileClaim = buildAssociatedFileContextClaim({
    subjectType: opts.lookupType,
    subjectValue: opts.value,
    files,
    externalIdPrefix: "otx:associated_files",
  });
  return fileClaim ? [...claims, fileClaim] : claims;
}

async function attachAssociatedFileFamilyLabels(
  claims: NormalizedClaim[],
  opts: {
    apiKey?: string;
    fetch: typeof fetch;
    signal?: AbortSignal;
  }
): Promise<NormalizedClaim[]> {
  if (!opts.apiKey?.trim()) return claims;
  const idx = claims.findIndex(
    (c) =>
      c.claimType === "document_reference" &&
      c.externalId.startsWith("otx:associated_files:") &&
      (c.hints?.associatedIndicators?.length ?? 0) > 0
  );
  if (idx < 0) return claims;
  const claim = claims[idx]!;
  if ((claim.hints?.malwareFamilies?.length ?? 0) > 0) return claims;

  const hashes = (claim.hints?.associatedIndicators ?? [])
    .filter((peer) => peer.type === "hash_sha256" || peer.type === "hash_md5")
    .map((peer) => peer.value);
  if (hashes.length === 0) return claims;

  const familyByHash = await lookupMalwareBazaarSignaturesForHashes({
    hashes,
    apiKey: opts.apiKey,
    fetch: opts.fetch,
    signal: opts.signal,
  });
  if (familyByHash.size === 0) return claims;

  const files = (claim.hints?.associatedIndicators ?? []).map((peer) => ({
    hash: peer.value,
    type: peer.type,
    observedAt: peer.observedAt ?? claim.observedAt,
  }));
  const rebuilt = buildAssociatedFileContextClaim({
    subjectType: claim.indicatorType,
    subjectValue: claim.indicatorValue,
    files,
    familyByHash,
    externalIdPrefix: "otx:associated_files",
  });
  if (!rebuilt) return claims;
  const next = [...claims];
  next[idx] = rebuilt;
  return next;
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

// A genuine adversary/actor label is a short proper noun ("Salt Typhoon", "APT29",
// "Lazarus Group"). Community pulses abuse the `adversary` field three ways: some
// stuff a whole paragraph in (which leaked into the assessment as "adversary:
// <prose>"), others drop a bare domain ("pdfkit.net") or a 1–2 char fragment
// ("pi") that then reads as a fabricated actor attribution. Keep only short,
// proper-noun-shaped values — the malware / ATT&CK / tag markers still carry
// attribution for scoring and display.
const OTX_ADVERSARY_MIN_LEN = 3;
const OTX_ADVERSARY_MAX_LEN = 48;
const OTX_ADVERSARY_DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

function otxAdversaryNames(pulses: OtxPulseSummary[]): string[] {
  return pulses
    .map((p) => p.adversary?.replace(/\s+/g, " ").trim() ?? "")
    .filter(
      (name) =>
        name.length >= OTX_ADVERSARY_MIN_LEN &&
        name.length <= OTX_ADVERSARY_MAX_LEN &&
        !OTX_ADVERSARY_DOMAIN_RE.test(name)
    );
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
