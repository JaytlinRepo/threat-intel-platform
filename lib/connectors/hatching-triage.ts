// Hatching Triage adapter — automated malware-sandbox detonation as first-party
// behavioral evidence. Wraps Triage's public API (https://tria.ge), an ANY.RUN-
// class detonation service, and maps a sample's behavioral report into a single
// `sandbox_detonation` claim.
//
// WHY THIS CONNECTOR EXISTS (the gap it fills):
//   The scoring engine was architected for detonation evidence — `sandbox_detonation`
//   carries claim weight 22 (second only to internal network_telemetry) and is the
//   FIRST expected-evidence type in the hash completeness schema (scoring.ts). But no
//   adapter produced it, so file-hash verdicts rested entirely on borrowed VirusTotal
//   AV consensus. This connector supplies the missing first-party behavioral signal:
//   what the file DID when executed, not merely how many engines flagged its bytes.
//
// SEMANTICS (deliberate — the verdict is derived from the report's OWN behaviors,
// NOT from Triage's rolled-up summary score):
//   We parse the report internals — signatures (name / tags / ATT&CK), the extracted
//   malware config, and the network IOCs the sample contacted — and classify them
//   into a canonical high-severity behavior vocabulary (payload drop, C2 contact,
//   persistence, injection, credential access, ransomware; see scoring-detonation.ts).
//   The verdict then follows the behaviors:
//   - MALICIOUS: at least one high-severity behavior was observed. Emits a
//     `supporting` claim carrying the behaviors, family, extracted C2 IOCs and
//     ATT&CK, with a machine-parseable `[[det …]]` tail the scorer floors on.
//   - SUSPICIOUS: no high-severity behavior, but suspicious signatures fired
//     (evasion / discovery / mid-score). `supporting` at reduced confidence.
//   - CLEAN: nothing of concern. Emits a `neutral` claim: a single clean detonation
//     is DESCRIPTIVE, never a benign verdict. Evasive malware sandbox-checks and
//     sleeps; absence of malicious behavior in one run is not proof of safety
//     (mirrors the CIRCL "miss = silence" stance). Neutral records the observation
//     without moving the score down.
//   - A MISS (hash unknown to Triage) is silence — no claim, like a 404.
//
// We deliberately do NOT trust `analysis.score` as the verdict — that is the
// vendor's opaque summary. Per-signature scores ARE report internals and are used
// only to gauge suspicion when no high-severity behavior is present.
//
// This adapter never executes a sample or submits one for detonation. It reads an
// already-produced behavioral report and normalizes it into evidence. Detonation
// itself runs in Triage's isolated infrastructure, off the platform entirely.
//
// API docs: https://tria.ge/docs

import { isHashIndicatorType } from "../scoring-hash";
import type { IndicatorType } from "../types";
import type { Adapter, AdapterContext, AdapterResult, NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { createVendorCacheStatusTracker, withVendorEnrichmentCache } from "../enrichment/cache";
import {
  stampDetonationSummary,
  type DetonationBehavior,
  type DetonationVerdict,
} from "../scoring-detonation";

const TRIAGE_BASE = "https://tria.ge";
const TRIAGE_VENDOR_LABEL = "Hatching Triage";

/** Substring pinned into the claim summary so downstream (pills / brief / scorer
 *  attribution path) can recognize a detonation claim without re-parsing. Kept as
 *  the human marker; the machine floor keys on the `[[det …]]` tail instead. */
export const TRIAGE_DETONATION_MARKER = "sandbox detonation";

/** Triage per-signature `score` runs 0..10. A signature at/above this is a strong
 *  malicious signal; 3..7 is suspicious. Used ONLY to gauge suspicion when no
 *  high-severity behavior is parsed — never as the verdict itself. */
const TRIAGE_SIG_MALICIOUS_SCORE = 8;
const TRIAGE_SIG_SUSPICIOUS_SCORE = 3;

interface TriageConfig {
  apiKey?: string;
  /** Single-lookup path (Lookup product drives one hash at a time). */
  lookupValue?: string;
  lookupType?: IndicatorType;
  /** Watchlist path (scheduled pull over a tenant's hash inventory). */
  watchlist?: string[];
}

/** Triage search result row — we only need the sample id to fetch its overview. */
interface TriageSearchRow {
  id?: unknown;
}
interface TriageSearchResponse {
  data?: unknown;
}

/** Triage overview.json — loosely typed; we read a few known fields best-effort. */
interface TriageSignature {
  name?: unknown;
  score?: unknown;
  ttp?: unknown; // array of ATT&CK technique ids, e.g. ["T1059.001"]
  tags?: unknown;
}
interface TriageOverview {
  sample?: { id?: unknown; created?: unknown };
  analysis?: { score?: unknown; family?: unknown };
  signatures?: unknown;
  targets?: unknown;
  /** Decoded malware configs Triage extracted from the sample. Strongest signal:
   *  an extracted `config.c2` is a decoded C2 endpoint, not a merely-contacted host. */
  extracted?: unknown;
}

interface AssociatedIndicator {
  type: IndicatorType;
  value: string;
  relation?: string;
}

function toFiniteNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x).trim()).filter(Boolean);
}

function sigScore(sig: TriageSignature): number {
  return toFiniteNumber(sig.score) ?? 0;
}

/** All searchable text for a signature (name + tags), lowercased — the surface a
 *  behavior classifier keyword-matches against. */
function sigText(sig: TriageSignature): string {
  const name = typeof sig.name === "string" ? sig.name : "";
  const tags = asStringArray(sig.tags).join(" ");
  return `${name} ${tags}`.toLowerCase();
}

/** Canonical ATT&CK technique ids across every signature. */
function extractTechniques(signatures: TriageSignature[]): string[] {
  const out = new Set<string>();
  for (const sig of signatures) {
    for (const t of asStringArray(sig.ttp)) {
      if (/^T\d{4}(\.\d{3})?$/i.test(t)) out.add(t.toUpperCase());
    }
  }
  return [...out];
}

/** Malware-family labels from analysis.family, lowercased + deduped. */
function extractFamilies(overview: TriageOverview): string[] {
  const out = new Set<string>();
  for (const f of asStringArray(overview.analysis?.family)) out.add(f.toLowerCase());
  return [...out];
}

// ---- Behavior classification (Triage report internals → canonical vocabulary) ----
// Each high-severity behavior is detected from signature name/tags keywords OR the
// signature's ATT&CK technique. This is the WHOLE point of the connector: we read
// what the sample DID, not the vendor's summary number.

interface BehaviorRule {
  behavior: DetonationBehavior;
  keyword: RegExp;
  techniques: RegExp; // matches the technique prefix (e.g. T1055 matches T1055.001)
}

const BEHAVIOR_RULES: BehaviorRule[] = [
  {
    behavior: "payload_drop",
    keyword: /drop|writes? .*(exe|dll|executable|payload|binary)|download.*(exec|run|payload)|ingress tool|second[- ]stage/,
    techniques: /^T1105/,
  },
  {
    behavior: "c2",
    keyword: /command.?and.?control|\bc2\b|c&c|beacon|checks? ?in|connect.*(remote|server|c2)|http.*(post|request) to|contacts? .*(server|host|c2)|dns tunnel/,
    techniques: /^T1071|^T1095|^T1571|^T1102|^T1090|^T1568/,
  },
  {
    behavior: "persistence",
    keyword: /persist|run key|registry run|autostart|auto[- ]?run|startup (folder|item)|scheduled task|service install|creates? service|boot|logon script/,
    techniques: /^T1547|^T1053|^T1543|^T1546|^T1037/,
  },
  {
    behavior: "injection",
    keyword: /inject|process hollow|hollowing|reflective|process doppel|apc queue|shellcode|maps? .*(writable|executable)/,
    techniques: /^T1055|^T1620/,
  },
  {
    behavior: "credential_access",
    keyword: /credential|password|browser (data|login|cookie)|steal.*(cookie|wallet|password|token)|lsass|keylog|clipboard hijack/,
    techniques: /^T1003|^T1555|^T1552|^T1056|^T1539|^T1115/,
  },
  {
    behavior: "ransomware",
    keyword: /ransom|encrypt.*(file|data|document)|shadow (copy|volume).*(delet|remov)|vssadmin.*delet|inhibit.*recover|drops? ransom note/,
    techniques: /^T1486|^T1490/,
  },
];

/** Signatures that only raise SUSPICION (not a high-severity behavior): evasion,
 *  anti-analysis, generic discovery/enumeration. Used to distinguish suspicious
 *  from clean when no high-severity behavior fired. */
const SUSPICION_KEYWORD =
  /obfuscat|packed|anti-?(vm|debug|analysis|sandbox)|sandbox|evasion|time.?based|enumerat|discovery|queries? (system|os|registry)|suspicious/;
const SUSPICION_TECHNIQUES = /^T1027|^T1497|^T1140|^T1070|^T1057|^T1082|^T1083|^T1518|^T1012/;

/** Derive the high-severity behaviors present in the report. A behavior counts
 *  when a signature with a non-trivial score matches its keyword OR technique. */
function extractBehaviors(signatures: TriageSignature[]): DetonationBehavior[] {
  const found = new Set<DetonationBehavior>();
  for (const sig of signatures) {
    // A behavior signature at score 0 is informational noise — require a real hit.
    if (sigScore(sig) < 1) continue;
    const text = sigText(sig);
    const ttps = asStringArray(sig.ttp).map((t) => t.toUpperCase());
    for (const rule of BEHAVIOR_RULES) {
      if (found.has(rule.behavior)) continue;
      if (rule.keyword.test(text) || ttps.some((t) => rule.techniques.test(t))) {
        found.add(rule.behavior);
      }
    }
  }
  // Preserve the canonical vocabulary order for stable stamps/tests.
  return BEHAVIOR_RULES.map((r) => r.behavior).filter((b) => found.has(b));
}

/** True when any signature indicates suspicious-but-not-threat-grade activity. */
function hasSuspicionSignal(signatures: TriageSignature[]): boolean {
  return signatures.some((sig) => {
    if (sigScore(sig) >= TRIAGE_SIG_MALICIOUS_SCORE) return true;
    if (sigScore(sig) < TRIAGE_SIG_SUSPICIOUS_SCORE) return false;
    const text = sigText(sig);
    const ttps = asStringArray(sig.ttp).map((t) => t.toUpperCase());
    return SUSPICION_KEYWORD.test(text) || ttps.some((t) => SUSPICION_TECHNIQUES.test(t));
  });
}

function looksLikeIp(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

/** Classify a C2/host string ("1.2.3.4:443", "http://x/gate.php", "evil.tld") into
 *  a normalized associated indicator. Best-effort; skips unparseable values. */
function classifyEndpoint(raw: string, relation: string): AssociatedIndicator | null {
  const value = raw.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return { type: "url", value, relation };
  // Strip a trailing :port from host[:port] forms.
  const host = value.replace(/:\d+$/, "").replace(/^\/+/, "");
  if (!host || /\s/.test(host)) return null;
  if (looksLikeIp(host)) return { type: "ip", value: host, relation };
  if (host.includes(".")) return { type: "domain", value: host.toLowerCase(), relation };
  return null;
}

/** Pull decoded C2 endpoints from Triage's extracted malware configs. These are
 *  the STRONGEST network signal — a decoded config, not a merely-contacted host —
 *  so they count toward the detonation floor's `c2ioc`. */
function extractC2Config(overview: TriageOverview): AssociatedIndicator[] {
  const out: AssociatedIndicator[] = [];
  const entries = Array.isArray(overview.extracted) ? overview.extracted : [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const config = (entry as { config?: unknown }).config;
    if (!config || typeof config !== "object") continue;
    for (const c2 of asStringArray((config as { c2?: unknown }).c2)) {
      const ind = classifyEndpoint(c2, "c2");
      if (ind) out.push(ind);
    }
  }
  return out;
}

/** Pull the network IOCs the sample CONTACTED during detonation (targets[].iocs).
 *  Context, not confirmed C2 — relation "contacted", not counted in the floor. */
function extractContactedIocs(overview: TriageOverview): AssociatedIndicator[] {
  const out: AssociatedIndicator[] = [];
  const targets = Array.isArray(overview.targets) ? overview.targets : [];
  for (const target of targets) {
    if (!target || typeof target !== "object") continue;
    const iocs = (target as { iocs?: unknown }).iocs;
    if (!iocs || typeof iocs !== "object") continue;
    const rec = iocs as { ips?: unknown; domains?: unknown; urls?: unknown };
    for (const ip of asStringArray(rec.ips)) {
      const ind = classifyEndpoint(ip, "contacted");
      if (ind) out.push(ind);
    }
    for (const d of asStringArray(rec.domains)) {
      const ind = classifyEndpoint(d, "contacted");
      if (ind) out.push(ind);
    }
    for (const u of asStringArray(rec.urls)) {
      const ind = classifyEndpoint(u, "contacted");
      if (ind) out.push(ind);
    }
  }
  return out;
}

function dedupeIndicators(indicators: AssociatedIndicator[]): AssociatedIndicator[] {
  const seen = new Set<string>();
  const out: AssociatedIndicator[] = [];
  for (const ind of indicators) {
    const key = `${ind.type}:${ind.value}:${ind.relation ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ind);
  }
  return out;
}

export const hatchingTriageAdapter: Adapter = {
  descriptor: {
    kind: "hatching_triage",
    vendor: "Hatching",
    displayName: "Hatching Triage",
    pullOutput: "claims",
    defaultPollIntervalMinutes: 240,
    authFields: [
      {
        key: "apiKey",
        label: "API key",
        kind: "secret",
        helper: "Hatching Triage API token (tria.ge). Public tier is sufficient for hash lookups.",
      },
    ],
  },

  async pull(ctx: AdapterContext): Promise<AdapterResult> {
    const config = ctx.config as TriageConfig;

    // Detonation evidence is only meaningful for file hashes — an IP/domain/URL
    // has no sample to detonate. Filter to hashes and drop everything else.
    const targets = resolveHashTargets(config, ctx);
    if (targets.length === 0) return { claims: [] };

    if (!config.apiKey) {
      // No credential configured: emit a representative fixture so the connector
      // is demoable in the prototype (mirrors virustotal.ts fixture fallback).
      return fixtureResult(targets[0]);
    }

    const http = ctx.fetch ?? fetch;
    const claims: NormalizedClaim[] = [];
    let newest = 0;
    const cacheStatus = createVendorCacheStatusTracker();

    for (const { type, value } of targets) {
      if (ctx.signal?.aborted) {
        throw new AdapterError("transient", "pull cancelled by caller");
      }
      const cached = await withVendorEnrichmentCache({
        lastFetchedByTenantId: ctx.tenantId,
        kind: "hatching_triage",
        indicatorType: type,
        indicatorValue: value,
        pullConfig: {},
        bypassCache: ctx.bypassVendorCache,
        fetch: async () => ({
          claims: await fetchTriageClaim(value, type, config.apiKey!, http, ctx.signal),
        }),
      });
      cacheStatus.record(cached);
      for (const claim of cached.claims) {
        claims.push(claim);
        const t = new Date(claim.observedAt).getTime();
        if (t > newest) newest = t;
      }
    }

    return {
      claims,
      newestObservedAt: newest ? new Date(newest).toISOString() : undefined,
      ...cacheStatus.result(),
    };
  },
};

function resolveHashTargets(
  config: TriageConfig,
  ctx: AdapterContext
): Array<{ type: IndicatorType; value: string }> {
  const seen = new Set<string>();
  const out: Array<{ type: IndicatorType; value: string }> = [];

  const push = (type: IndicatorType | undefined, raw: string) => {
    const value = raw.trim().toLowerCase();
    if (!value) return;
    // Infer hash type from length when the caller didn't pass one (watchlist path).
    const resolvedType: IndicatorType | undefined =
      type ?? (value.length === 64 ? "hash_sha256" : value.length === 32 ? "hash_md5" : undefined);
    if (!resolvedType || !isHashIndicatorType(resolvedType)) return;
    if (seen.has(value)) return;
    seen.add(value);
    out.push({ type: resolvedType, value });
  };

  if (config.lookupValue) push(config.lookupType, config.lookupValue);
  for (const w of config.watchlist ?? []) push(undefined, w);
  for (const inv of ctx.inventoryIndicators ?? []) push(inv.type, inv.value);

  return out;
}

async function fetchTriageClaim(
  value: string,
  type: IndicatorType,
  apiKey: string,
  doFetch: typeof fetch,
  signal: AbortSignal | undefined
): Promise<NormalizedClaim[]> {
  const authHeaders = { Authorization: `Bearer ${apiKey}`, Accept: "application/json" };
  // Query by the correct hash field — Triage indexes sha256 and md5 separately, so
  // an md5 lookup issued as sha256: would silently never match.
  const queryField = type === "hash_md5" ? "md5" : "sha256";

  // 1) Find the most recent public sample for this hash.
  let searchRes: Response;
  try {
    searchRes = await doFetch(
      `${TRIAGE_BASE}/api/v0/search?query=${encodeURIComponent(`${queryField}:${value}`)}`,
      { headers: authHeaders, signal }
    );
  } catch (err) {
    throw new AdapterError(
      "transient",
      `Triage search failed: ${err instanceof Error ? err.message : "network error"}`
    );
  }
  if (searchRes.status === 401 || searchRes.status === 403) {
    throw new AdapterError("auth", "Triage rejected the API token");
  }
  if (searchRes.status === 429) {
    const retry = Number(searchRes.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "Triage rate limit hit", retry);
  }
  if (searchRes.status >= 500) {
    throw new AdapterError("transient", `Triage search returned ${searchRes.status}`);
  }
  if (!searchRes.ok) return [];

  let sampleId: string | null = null;
  try {
    const parsed = (await searchRes.json()) as TriageSearchResponse;
    const rows = Array.isArray(parsed?.data) ? (parsed.data as TriageSearchRow[]) : [];
    const first = rows.find((r) => typeof r.id === "string" && r.id);
    sampleId = first ? String(first.id) : null;
  } catch {
    return [];
  }
  // Hash unknown to Triage — silence, not a benign signal.
  if (!sampleId) return [];

  // 2) Fetch the behavioral overview for that sample.
  let overviewRes: Response;
  try {
    overviewRes = await doFetch(
      `${TRIAGE_BASE}/api/v0/samples/${encodeURIComponent(sampleId)}/overview.json`,
      { headers: authHeaders, signal }
    );
  } catch (err) {
    throw new AdapterError(
      "transient",
      `Triage overview failed: ${err instanceof Error ? err.message : "network error"}`
    );
  }
  if (overviewRes.status >= 500) {
    throw new AdapterError("transient", `Triage overview returned ${overviewRes.status}`);
  }
  if (!overviewRes.ok) return [];

  let overview: TriageOverview;
  try {
    const parsed = await overviewRes.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    overview = parsed as TriageOverview;
  } catch {
    return [];
  }

  return [buildDetonationClaim(value, type, sampleId, overview)];
}

/** Map a Triage overview into a single normalized sandbox_detonation claim. The
 *  verdict is derived from the report's OWN behaviors (extractBehaviors), never
 *  from the vendor summary `analysis.score`. */
function buildDetonationClaim(
  value: string,
  type: IndicatorType,
  sampleId: string,
  overview: TriageOverview
): NormalizedClaim {
  const score = toFiniteNumber(overview.analysis?.score);
  const signatures = Array.isArray(overview.signatures)
    ? (overview.signatures as TriageSignature[])
    : [];
  const families = extractFamilies(overview);
  const techniques = extractTechniques(signatures);

  // The core of the rework: classify report internals into behaviors and network
  // IOCs, then derive the verdict from THOSE — not the summary score.
  const behaviors = extractBehaviors(signatures);
  const c2Config = dedupeIndicators(extractC2Config(overview));
  const contacted = dedupeIndicators(extractContactedIocs(overview));
  // An extracted C2 config implies C2 behavior even if no signature named it.
  if (c2Config.length > 0 && !behaviors.includes("c2")) behaviors.unshift("c2");

  const verdict: DetonationVerdict =
    behaviors.length > 0
      ? "malicious"
      : hasSuspicionSignal(signatures)
        ? "suspicious"
        : "clean";

  // Supporting when the detonation saw threat (or suspicious) behavior; a clean
  // run is neutral/descriptive — never a benign verdict (evasive malware exists).
  const signal: NormalizedClaim["signal"] = verdict === "clean" ? "neutral" : "supporting";

  // Confidence follows behavioral strength, not the opaque summary score: more
  // high-severity behaviors (and a decoded C2 config) => higher confidence.
  const sourceConfidence =
    verdict === "malicious"
      ? Math.min(0.95, 0.8 + 0.05 * behaviors.length + (c2Config.length > 0 ? 0.05 : 0))
      : verdict === "suspicious"
        ? 0.6
        : 0.4;

  const summary = stampDetonationSummary({
    vendorLabel: TRIAGE_VENDOR_LABEL,
    verdict,
    behaviors,
    families,
    c2IocCount: c2Config.length,
    score,
    signatureCount: signatures.length,
    techniques,
  });

  const now = new Date().toISOString();
  const observedAt =
    typeof overview.sample?.created === "string" ? overview.sample.created : now;

  const associatedIndicators = dedupeIndicators([...c2Config, ...contacted]);

  return {
    externalId: `hatchingtriage:${sampleId}:${value}`,
    indicatorType: type,
    indicatorValue: value,
    claimType: "sandbox_detonation",
    claimSummary: summary,
    sourceConfidence,
    observedAt,
    assertedAt: now,
    signal,
    hints: {
      tags: [...families, ...(verdict === "malicious" ? ["malware"] : [])],
      mitreTechniques: techniques.length ? techniques : undefined,
      associatedIndicators: associatedIndicators.length ? associatedIndicators : undefined,
    },
  };
}

/** Representative fixture used when no API key is configured (prototype demo). */
function fixtureResult(target: { type: IndicatorType; value: string }): AdapterResult {
  const now = new Date().toISOString();
  const behaviors: DetonationBehavior[] = ["payload_drop", "c2", "persistence", "injection"];
  return {
    claims: [
      {
        externalId: `hatchingtriage:fixture:${target.value}`,
        indicatorType: target.type,
        indicatorValue: target.value,
        claimType: "sandbox_detonation",
        claimSummary: stampDetonationSummary({
          vendorLabel: TRIAGE_VENDOR_LABEL,
          verdict: "malicious",
          behaviors,
          families: ["asyncrat"],
          c2IocCount: 1,
          score: 10,
          signatureCount: 6,
          techniques: ["T1059.001", "T1547.001", "T1055"],
        }),
        sourceConfidence: 0.95,
        observedAt: now,
        assertedAt: now,
        signal: "supporting",
        hints: {
          tags: ["asyncrat", "malware"],
          mitreTechniques: ["T1059.001", "T1547.001", "T1055"],
          associatedIndicators: [{ type: "ip", value: "185.220.101.42", relation: "c2" }],
        },
      },
    ],
    newestObservedAt: now,
  };
}
