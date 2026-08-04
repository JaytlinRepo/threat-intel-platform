// VirusTotal enrichment depth — entity metadata and DNS resolutions beyond
// the base reputation_assertion claim. Used on on-demand enrichment (full);
// scheduled sync stays reputation-only to conserve API quota.

import type { IndicatorType } from "../types";
import type { NormalizedClaim } from "./types";
import { AdapterError } from "./types";
import { annotatePassiveDnsClaimSummary } from "../dns-pivot-signal";
import { normalizeIndicatorValue } from "../indicator-normalize";
import { resolveVtReputationSignal } from "../vt-reputation";

export const VT_BASE = "https://www.virustotal.com/api/v3";
export const VT_RESOLUTIONS_LIMIT = 5;

export interface VirusTotalEntityMetadata {
  entityType: string;
  country?: string;
  continent?: string;
  asn?: number;
  asOwner?: string;
  network?: string;
  communityReputation?: number;
  communityVotes?: { harmless: number; malicious: number };
  lastAnalysisDate?: string;
  // First time VT ever saw this entity (files: first_submission_date). Distinct
  // from lastAnalysisDate: first-submission vs last-analysis is the temporal-shape
  // ("was true then, is it true now") axis, previously unpopulated on the hash class.
  firstSubmissionDate?: string;
  registrar?: string;
  // File-specific (VT /files) — populated only for hash indicators. These are the
  // file report fields VT returns beyond the engine tally: identity (type, name),
  // the crowd's threat label, code-signing status, and named crowd detections.
  typeDescription?: string;
  fileSize?: number;
  meaningfulName?: string;
  /** popular_threat_classification.suggested_threat_label, e.g. "trojan.asyncrat/msil". */
  threatLabel?: string;
  /** popular_threat_classification.popular_threat_name top-voted family, e.g. "asyncrat".
   *  The crowd's ranked family name — cleaner + more pivotable than the compound
   *  threatLabel. Distinct axis from behavioral (sandbox) family attribution. */
  malwareFamily?: string;
  /** True only when the file carries a valid Authenticode signature. */
  signatureVerified?: boolean;
  signerName?: string;
  /** crowdsourced_yara_results rule names, deduped + capped. */
  yaraRuleNames?: string[];
  /** sigma_analysis_results rule titles, deduped + capped. */
  sigmaRuleTitles?: string[];
  /** Per-sandbox verdicts from VT's own detonations, e.g. "Zenbox: malicious (AsyncRAT)". */
  sandboxVerdicts?: string[];
}

export interface VirusTotalAssociatedIndicator {
  type: IndicatorType;
  value: string;
  relation: "passive_dns";
  observedAt: string;
}

export interface VirusTotalEnrichmentBundle {
  claims: NormalizedClaim[];
  metadata?: VirusTotalEntityMetadata;
  associatedIndicators: VirusTotalAssociatedIndicator[];
  quotaUsedPct?: number;
}

interface VTEntityResponse {
  data: {
    id: string;
    type: string;
    attributes: {
      last_analysis_date?: number;
      first_submission_date?: number;
      last_modification_date?: number;
      last_analysis_stats?: {
        malicious: number;
        suspicious: number;
        harmless: number;
        undetected: number;
      };
      reputation?: number;
      tags?: string[];
      country?: string;
      continent?: string;
      asn?: number;
      as_owner?: string;
      network?: string;
      total_votes?: { harmless?: number; malicious?: number };
      registrar?: string;
      // File-specific (VT /files) — present only on hash entities.
      type_description?: string;
      type_tags?: string[];
      size?: number;
      magic?: string;
      meaningful_name?: string;
      names?: string[];
      popular_threat_classification?: {
        suggested_threat_label?: string;
        popular_threat_category?: Array<{ count?: number; value?: string }>;
        popular_threat_name?: Array<{ count?: number; value?: string }>;
      };
      signature_info?: {
        verified?: string;
        product?: string;
        description?: string;
        signers?: string;
        subject?: string;
      };
      crowdsourced_yara_results?: Array<{
        rule_name?: string;
        ruleset_name?: string;
        author?: string;
        description?: string;
      }>;
      sigma_analysis_results?: Array<{
        rule_title?: string;
        rule_level?: string;
        rule_source?: string;
      }>;
      sandbox_verdicts?: Record<
        string,
        {
          category?: string;
          sandbox_name?: string;
          malware_classification?: string[];
          malware_names?: string[];
        }
      >;
    };
  };
}

interface VTResolutionResponse {
  data: Array<{
    id: string;
    attributes: {
      date?: number;
      host_name?: string;
      ip_address?: string;
    };
  }>;
}

export function entityRoute(value: string): string | null {
  const type = indicatorTypeForValue(value);
  const normalized = normalizeIndicatorValue(type, value);
  if (/^[a-fA-F0-9]{64}$/.test(normalized)) {
    return `files/${normalized}`;
  }
  if (/^[a-fA-F0-9]{32}$/.test(normalized)) {
    return `files/${normalized}`;
  }
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(normalized) || isIpv6Literal(normalized)) {
    return `ip_addresses/${encodeURIComponent(normalized)}`;
  }
  if (/^https?:\/\//i.test(normalized)) {
    return `urls/${urlId(normalized)}`;
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return null;
  }
  if (/^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(normalized)) {
    return `domains/${encodeURIComponent(normalized)}`;
  }
  return null;
}

export function indicatorTypeForValue(value: string): IndicatorType {
  const trimmed = value.trim();
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed) || isIpv6Literal(trimmed)) return "ip";
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) return "hash_sha256";
  if (/^[a-fA-F0-9]{32}$/.test(trimmed)) return "hash_md5";
  if (/^https?:\/\//i.test(trimmed)) return "url";
  return "domain";
}

function isIpv6Literal(value: string): boolean {
  return /^[0-9a-fA-F:]+$/.test(value) && value.includes(":");
}

export function resolutionsSupported(route: string): boolean {
  return route.startsWith("ip_addresses/") || route.startsWith("domains/");
}

export async function fetchVirusTotalEnrichment(
  value: string,
  options: {
    apiKey: string;
    enrichmentDepth?: "reputation" | "full";
    lastPullAt?: string;
    fetch?: typeof fetch;
    signal?: AbortSignal;
  }
): Promise<VirusTotalEnrichmentBundle> {
  const http = options.fetch ?? fetch;
  const indicatorType = indicatorTypeForValue(value);
  const normalized = normalizeIndicatorValue(indicatorType, value);
  const route = entityRoute(normalized);
  if (!route) {
    return { claims: [], associatedIndicators: [] };
  }

  const res = await http(`${VT_BASE}/${route}`, {
    headers: { "x-apikey": options.apiKey, accept: "application/json" },
    signal: options.signal,
  });

  throwForStatus(res);

  if (res.status === 404) {
    return { claims: [], associatedIndicators: [] };
  }

  let quotaUsedPct = quotaFromHeaders(res.headers);
  const body = (await res.json()) as VTEntityResponse;
  const claims: NormalizedClaim[] = [];
  const associatedIndicators: VirusTotalAssociatedIndicator[] = [];

  const reputation = reputationClaim(body, normalized, options.lastPullAt);
  if (reputation) claims.push(reputation);

  const metadata = extractMetadata(body);
  if (metadata) {
    // Community sentiment (both depths) — soft, malicious-direction only.
    const community = communityReputationClaim(body, metadata, normalized, options.lastPullAt);
    if (community) claims.push(community);
  }
  if (options.enrichmentDepth === "full" && metadata) {
    const networkClaim = networkTelemetryClaim(body, normalized, metadata);
    if (networkClaim) claims.push(networkClaim);
  }

  if (options.enrichmentDepth === "full" && resolutionsSupported(route)) {
    const resolutionRes = await http(
      `${VT_BASE}/${route}/resolutions?limit=${VT_RESOLUTIONS_LIMIT}`,
      {
        headers: { "x-apikey": options.apiKey, accept: "application/json" },
        signal: options.signal,
      }
    );

    if (resolutionRes.status === 404) {
      // No resolution history — still return entity claims.
    } else {
      throwForStatus(resolutionRes, { allow404: false });
      quotaUsedPct = quotaFromHeaders(resolutionRes.headers) ?? quotaUsedPct;
      const resolutionBody = (await resolutionRes.json()) as VTResolutionResponse;
      for (const row of resolutionBody.data ?? []) {
        const resolutionClaims = passiveDnsClaims(body, normalized, row);
        for (const claim of resolutionClaims) {
          claims.push(claim);
          const peer = associatedFromResolution(body.data.type, row);
          if (peer) associatedIndicators.push(peer);
        }
      }
    }
  }

  return { claims, metadata, associatedIndicators, quotaUsedPct };
}

function reputationClaim(
  body: VTEntityResponse,
  value: string,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  const attrs = body.data.attributes;
  const stats = attrs.last_analysis_stats;
  if (!stats) return null;

  const observedAt = attrs.last_analysis_date
    ? new Date(attrs.last_analysis_date * 1000).toISOString()
    : new Date().toISOString();

  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const total =
    stats.malicious + stats.suspicious + stats.harmless + stats.undetected;
  const reputation = resolveVtReputationSignal({
    malicious: stats.malicious,
    suspicious: stats.suspicious,
    harmless: stats.harmless,
    undetected: stats.undetected,
  });

  const indicatorType = indicatorTypeForValue(value);
  const indicatorValue = normalizeIndicatorValue(indicatorType, value);

  return {
    externalId: `virustotal:${body.data.type}:${body.data.id}:${observedAt}`,
    indicatorType,
    indicatorValue,
    claimType: "reputation_assertion",
    claimSummary: `VirusTotal: ${stats.malicious} malicious · ${stats.suspicious} suspicious · ${stats.harmless} harmless (${total} engines)`,
    sourceConfidence: reputation.sourceConfidence,
    observedAt,
    assertedAt: observedAt,
    signal: reputation.signal,
    hints: { tags: attrs.tags ?? [] },
  };
}

/**
 * VirusTotal community reputation/votes as a SOFT, malicious-direction-only
 * signal. Uses claimType `community_reputation` so it never collides with the
 * engine `reputation_assertion` under selectScoringEvidence's (source, claimType)
 * key. Community sentiment may raise suspicion but must never vouch benign:
 * benign is reserved for detection-grade engine consensus (`reputationClaim`).
 * Emitted only when community sentiment is clearly net-malicious; otherwise null.
 */
const VT_COMMUNITY_NEGATIVE_REPUTATION = -25;
const VT_COMMUNITY_MIN_MALICIOUS_VOTES = 3;

function communityReputationClaim(
  body: VTEntityResponse,
  metadata: VirusTotalEntityMetadata,
  value: string,
  lastPullAt: string | undefined
): NormalizedClaim | null {
  const rep = metadata.communityReputation;
  const votes = metadata.communityVotes;
  const repNegative = rep != null && rep <= VT_COMMUNITY_NEGATIVE_REPUTATION;
  const votesNegative =
    votes != null &&
    votes.malicious >= VT_COMMUNITY_MIN_MALICIOUS_VOTES &&
    votes.malicious > votes.harmless;
  if (!repNegative && !votesNegative) return null;

  const observedAt = metadata.lastAnalysisDate ?? new Date().toISOString();
  if (lastPullAt && new Date(observedAt).getTime() <= new Date(lastPullAt).getTime()) {
    return null;
  }

  const indicatorType = indicatorTypeForValue(value);
  const indicatorValue = normalizeIndicatorValue(indicatorType, value);
  const parts = [
    rep != null ? `reputation ${rep}` : null,
    votes ? `${votes.malicious} malicious / ${votes.harmless} harmless votes` : null,
  ].filter(Boolean);

  return {
    externalId: `virustotal:${body.data.type}:${body.data.id}:community:${observedAt}`,
    indicatorType,
    indicatorValue,
    claimType: "community_reputation",
    claimSummary: `VirusTotal community sentiment: ${parts.join(" · ")}`,
    // Soft — community crowd sentiment, below the authoritative-detection bar.
    sourceConfidence: 0.35,
    observedAt,
    assertedAt: observedAt,
    signal: "supporting",
  };
}

/** Dedupe (case-insensitive), drop blanks, cap to `limit`. */
function cappedUnique(values: Array<string | undefined>, limit: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw?.trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

/** VT's per-sandbox verdicts collapsed to "Sandbox: category (Family)" strings. */
function extractSandboxVerdicts(
  verdicts: VTEntityResponse["data"]["attributes"]["sandbox_verdicts"]
): string[] {
  if (!verdicts) return [];
  const out: string[] = [];
  for (const [key, v] of Object.entries(verdicts)) {
    const category = v.category?.trim();
    if (!category || category === "harmless" || category === "undetected") continue;
    const name = (v.sandbox_name ?? key).trim();
    const family = cappedUnique(v.malware_names ?? v.malware_classification ?? [], 2);
    const familyPart = family.length > 0 ? ` (${family.join(", ")})` : "";
    out.push(`${name}: ${category}${familyPart}`);
  }
  return out.slice(0, 3);
}

function extractFileMetadata(
  attrs: VTEntityResponse["data"]["attributes"]
): Pick<
  VirusTotalEntityMetadata,
  | "typeDescription"
  | "fileSize"
  | "meaningfulName"
  | "threatLabel"
  | "malwareFamily"
  | "signatureVerified"
  | "signerName"
  | "yaraRuleNames"
  | "sigmaRuleTitles"
  | "sandboxVerdicts"
> {
  const threatLabel = attrs.popular_threat_classification?.suggested_threat_label?.trim();
  // Top-voted crowd family name (popular_threat_name is count-ranked but not
  // guaranteed sorted — pick the highest count defensively).
  const malwareFamily = (attrs.popular_threat_classification?.popular_threat_name ?? [])
    .filter((n): n is { count?: number; value: string } => Boolean(n.value?.trim()))
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))[0]
    ?.value.trim();
  const sig = attrs.signature_info;
  const signatureVerified = sig?.verified?.trim().toLowerCase() === "signed";
  const signerName = signatureVerified
    ? sig?.signers?.trim() || sig?.subject?.trim() || sig?.product?.trim() || undefined
    : undefined;
  const yaraRuleNames = cappedUnique(
    (attrs.crowdsourced_yara_results ?? []).map((r) => r.rule_name),
    5
  );
  const sigmaRuleTitles = cappedUnique(
    (attrs.sigma_analysis_results ?? []).map((r) => r.rule_title),
    5
  );
  const sandboxVerdicts = extractSandboxVerdicts(attrs.sandbox_verdicts);

  return {
    typeDescription: attrs.type_description?.trim() || undefined,
    fileSize: typeof attrs.size === "number" ? attrs.size : undefined,
    meaningfulName: attrs.meaningful_name?.trim() || attrs.names?.[0]?.trim() || undefined,
    threatLabel: threatLabel || undefined,
    malwareFamily: malwareFamily || undefined,
    signatureVerified: signatureVerified || undefined,
    signerName,
    yaraRuleNames: yaraRuleNames.length > 0 ? yaraRuleNames : undefined,
    sigmaRuleTitles: sigmaRuleTitles.length > 0 ? sigmaRuleTitles : undefined,
    sandboxVerdicts: sandboxVerdicts.length > 0 ? sandboxVerdicts : undefined,
  };
}

function extractMetadata(body: VTEntityResponse): VirusTotalEntityMetadata | undefined {
  const attrs = body.data.attributes;
  const lastAnalysisDate = attrs.last_analysis_date
    ? new Date(attrs.last_analysis_date * 1000).toISOString()
    : undefined;
  const firstSubmissionDate = attrs.first_submission_date
    ? new Date(attrs.first_submission_date * 1000).toISOString()
    : undefined;

  const file = extractFileMetadata(attrs);
  const hasFileMeta = Object.values(file).some((v) => v != null);

  const hasData =
    attrs.country ||
    attrs.continent ||
    attrs.asn ||
    attrs.as_owner ||
    attrs.network ||
    attrs.registrar ||
    attrs.reputation != null ||
    attrs.total_votes ||
    lastAnalysisDate ||
    firstSubmissionDate ||
    hasFileMeta;

  if (!hasData) return undefined;

  return {
    entityType: body.data.type,
    country: attrs.country,
    continent: attrs.continent,
    asn: attrs.asn,
    asOwner: attrs.as_owner,
    network: attrs.network,
    communityReputation: attrs.reputation,
    communityVotes: attrs.total_votes
      ? {
          harmless: attrs.total_votes.harmless ?? 0,
          malicious: attrs.total_votes.malicious ?? 0,
        }
      : undefined,
    lastAnalysisDate,
    firstSubmissionDate,
    registrar: attrs.registrar,
    ...file,
  };
}

function networkTelemetryClaim(
  body: VTEntityResponse,
  value: string,
  metadata: VirusTotalEntityMetadata
): NormalizedClaim | null {
  const stamp =
    body.data.attributes.last_modification_date ??
    body.data.attributes.last_analysis_date ??
    Math.floor(Date.now() / 1000);
  const observedAt = new Date(stamp * 1000).toISOString();
  const parts: string[] = [];

  if (metadata.country) {
    parts.push(metadata.continent ? `${metadata.country} (${metadata.continent})` : metadata.country);
  }
  if (metadata.asn != null && metadata.asOwner) {
    parts.push(`AS${metadata.asn} ${metadata.asOwner}`);
  } else if (metadata.asOwner) {
    parts.push(metadata.asOwner);
  } else if (metadata.asn != null) {
    parts.push(`AS${metadata.asn}`);
  }
  if (metadata.network) parts.push(metadata.network);
  if (metadata.registrar) parts.push(`registrar ${metadata.registrar}`);
  if (metadata.communityReputation != null) {
    parts.push(`community score ${metadata.communityReputation}`);
  }
  if (metadata.communityVotes) {
    parts.push(
      `${metadata.communityVotes.malicious} malicious / ${metadata.communityVotes.harmless} harmless votes`
    );
  }
  if (metadata.lastAnalysisDate) {
    parts.push(`last scanned ${metadata.lastAnalysisDate.slice(0, 10)}`);
  }

  if (parts.length === 0) return null;

  const indicatorType = indicatorTypeForValue(value);
  const indicatorValue = normalizeIndicatorValue(indicatorType, value);

  return {
    externalId: `virustotal:network:${body.data.type}:${body.data.id}:${stamp}`,
    indicatorType,
    indicatorValue,
    claimType: "network_telemetry",
    claimSummary: `VirusTotal network: ${parts.join(" · ")}`,
    sourceConfidence: 0.7,
    observedAt,
    assertedAt: observedAt,
    signal: "neutral",
    hints: { vtMetadata: metadata },
  };
}

function passiveDnsClaims(
  body: VTEntityResponse,
  subjectValue: string,
  row: VTResolutionResponse["data"][number]
): NormalizedClaim[] {
  const attrs = row.attributes;
  const host = attrs.host_name?.trim();
  const ip = attrs.ip_address?.trim();
  if (!host || !ip) return [];

  const observedAt = attrs.date
    ? new Date(attrs.date * 1000).toISOString()
    : new Date().toISOString();
  const dateKey = attrs.date ?? observedAt;

  const peerType = body.data.type === "ip_address" ? ("domain" as const) : ("ip" as const);
  const peerRaw = body.data.type === "ip_address" ? host : ip;
  const peer = {
    type: peerType,
    value: normalizeIndicatorValue(peerType, peerRaw),
  };
  const indicatorType = indicatorTypeForValue(subjectValue);
  const indicatorValue = normalizeIndicatorValue(indicatorType, subjectValue);

  return [
    {
      externalId: `virustotal:passive_dns:${host}:${ip}:${dateKey}`,
      indicatorType,
      indicatorValue,
      claimType: "passive_dns",
      claimSummary: annotatePassiveDnsClaimSummary(
        `VirusTotal resolution: ${host} ↔ ${ip}`
      ),
      sourceConfidence: 0.65,
      observedAt,
      assertedAt: observedAt,
      signal: "neutral",
      hints: {
        associatedIndicators: [{ type: peer.type, value: peer.value, relation: "passive_dns" }],
      },
    },
  ];
}

function associatedFromResolution(
  entityType: string,
  row: VTResolutionResponse["data"][number]
): VirusTotalAssociatedIndicator | null {
  const attrs = row.attributes;
  const host = attrs.host_name?.trim();
  const ip = attrs.ip_address?.trim();
  if (!host || !ip) return null;

  const observedAt = attrs.date
    ? new Date(attrs.date * 1000).toISOString()
    : new Date().toISOString();

  if (entityType === "ip_address") {
    return {
      type: "domain",
      value: normalizeIndicatorValue("domain", host),
      relation: "passive_dns",
      observedAt,
    };
  }
  if (entityType === "domain") {
    return {
      type: "ip",
      value: normalizeIndicatorValue("ip", ip),
      relation: "passive_dns",
      observedAt,
    };
  }
  return null;
}

function quotaFromHeaders(headers: Headers): number | undefined {
  const quotaRemaining = headers.get("x-apihub-quota-remaining");
  const quotaMax = headers.get("x-apihub-quota-max");
  if (!quotaRemaining || !quotaMax) return undefined;
  const max = Number(quotaMax);
  const rem = Number(quotaRemaining);
  if (max <= 0) return undefined;
  return 1 - rem / max;
}

function throwForStatus(res: Response, options?: { allow404?: boolean }) {
  if (options?.allow404 !== false && res.status === 404) return;
  if (res.status === 401 || res.status === 403) {
    throw new AdapterError("auth", "VirusTotal rejected the API key");
  }
  if (res.status === 429) {
    const retry = Number(res.headers.get("retry-after") ?? "60");
    throw new AdapterError("rate_limit", "VirusTotal rate limit hit", retry);
  }
  if (res.status >= 500) {
    throw new AdapterError("transient", `VirusTotal returned ${res.status}`);
  }
  if (!res.ok) {
    throw new AdapterError("permanent", `VirusTotal returned ${res.status}`);
  }
}

function urlId(url: string): string {
  const bytes = new TextEncoder().encode(url);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
