/**
 * Associated-file context for indicator enrichment.
 *
 * OTX (and similar) can list file hashes seen with an IP/domain/URL. Those
 * hashes are association context — not a malice verdict for the subject —
 * so they land as weight-0 `document_reference` claims with
 * `hints.associatedIndicators`. Optional MalwareBazaar lookups attach family
 * labels the same way (still unscored).
 */

import type { NormalizedClaim } from "@/lib/connectors/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType } from "@/lib/types";

export const OTX_ASSOCIATED_FILE_RELATION = "associated file";
export const MAX_OTX_ASSOCIATED_FILES = 8;
export const MAX_ASSOCIATED_FILE_FAMILY_LOOKUPS = 5;
/** Stamp on OTX claims after the /malware probe runs (even when zero files). */
export const OTX_ASSOCIATED_FILES_PROBE = "otx_associated_files_v1";

const MALWAREBAZAAR_BASE = "https://mb-api.abuse.ch/api/v1";

export function stampOtxAssociatedFilesProbe(claims: NormalizedClaim[]): NormalizedClaim[] {
  return claims.map((claim) => {
    const existing = claim.hints?.enrichmentProbes ?? [];
    if (existing.includes(OTX_ASSOCIATED_FILES_PROBE)) return claim;
    return {
      ...claim,
      hints: {
        ...claim.hints,
        enrichmentProbes: [...existing, OTX_ASSOCIATED_FILES_PROBE],
      },
    };
  });
}

function enrichmentHasOtxAssociatedFilesProbe(enrichment: EnrichmentResult): boolean {
  if ((enrichment.completedEnrichmentProbes ?? []).includes(OTX_ASSOCIATED_FILES_PROBE)) {
    return true;
  }
  const otx = enrichment.sources.find((source) => source.kind === "alienvault_otx");
  if (!otx) return false;
  return otx.claims.some((claim) =>
    (claim.hints?.enrichmentProbes ?? []).includes(OTX_ASSOCIATED_FILES_PROBE)
  );
}

/**
 * True when Lookup should re-pull OTX so `/malware` associated-file context can
 * land. Covers: pre-feature sessions (success, no stamp), OTX never present,
 * and OTX error/empty/timeout. Stops after `completedEnrichmentProbes` marks
 * the probe attempted (avoids reopen loops on persistent OTX outages).
 */
export function enrichmentMissingOtxAssociatedFilesProbe(
  enrichment: EnrichmentResult | null | undefined,
  indicatorType: IndicatorType
): boolean {
  if (!enrichment) return false;
  if (indicatorType === "hash_sha256" || indicatorType === "hash_md5") return false;
  if (enrichmentHasOtxAssociatedFilesProbe(enrichment)) return false;

  const otx = enrichment.sources.find((source) => source.kind === "alienvault_otx");
  if (!otx) return true;
  // Credential skips are handled by enrichmentCredentialSkippedKinds.
  if (otx.status === "skipped") return false;
  if (otx.status === "error" || otx.status === "empty") return true;
  // success — needs /malware backfill when the probe stamp was never written
  return otx.status === "success";
}

/** Mark the OTX associated-files probe as attempted so recovery does not loop. */
export function withOtxAssociatedFilesProbeMarked(
  enrichment: EnrichmentResult
): EnrichmentResult {
  if (enrichmentHasOtxAssociatedFilesProbe(enrichment)) return enrichment;
  const existing = enrichment.completedEnrichmentProbes ?? [];
  return {
    ...enrichment,
    completedEnrichmentProbes: [...existing, OTX_ASSOCIATED_FILES_PROBE],
  };
}

export function hashIndicatorTypeFromValue(value: string): IndicatorType | null {
  const hex = value.trim().toLowerCase();
  if (/^[a-f0-9]{64}$/.test(hex)) return "hash_sha256";
  if (/^[a-f0-9]{32}$/.test(hex)) return "hash_md5";
  return null;
}

interface OtxMalwareRow {
  hash?: string;
  date?: string;
}

interface OtxMalwareResponse {
  data?: OtxMalwareRow[];
  count?: number;
}

/** Fetch OTX `/malware` associated hashes for an indicator (best-effort). */
export async function fetchOtxAssociatedFileHashes(input: {
  otxType: string;
  value: string;
  apiKey: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}): Promise<Array<{ hash: string; type: IndicatorType; observedAt?: string }>> {
  const http = input.fetch ?? fetch;
  const url = `https://otx.alienvault.com/api/v1/indicators/${input.otxType}/${encodeURIComponent(input.value)}/malware`;
  try {
    const res = await http(url, {
      headers: {
        "X-OTX-API-KEY": input.apiKey,
        accept: "application/json",
      },
      signal: input.signal,
    });
    if (!res.ok) return [];
    const body = (await res.json()) as OtxMalwareResponse;
    const out: Array<{ hash: string; type: IndicatorType; observedAt?: string }> = [];
    const seen = new Set<string>();
    for (const row of body.data ?? []) {
      const hash = row.hash?.trim().toLowerCase();
      if (!hash) continue;
      const type = hashIndicatorTypeFromValue(hash);
      if (!type) continue;
      if (seen.has(hash)) continue;
      seen.add(hash);
      out.push({ hash, type, observedAt: row.date });
      if (out.length >= MAX_OTX_ASSOCIATED_FILES) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** MalwareBazaar signature for a hash — context only; never a scored claim. */
export async function lookupMalwareBazaarSignature(input: {
  hash: string;
  apiKey: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}): Promise<string | null> {
  const http = input.fetch ?? fetch;
  try {
    const res = await http(`${MALWAREBAZAAR_BASE}/`, {
      method: "POST",
      headers: {
        "Auth-Key": input.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: "get_info", hash: input.hash }),
      signal: input.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      query_status?: string;
      data?: Array<{ signature?: string | null }>;
    };
    if (body.query_status !== "ok" || !body.data?.length) return null;
    const signature = body.data[0]?.signature?.trim();
    return signature && signature.toLowerCase() !== "unknown" ? signature : null;
  } catch {
    return null;
  }
}

export async function lookupMalwareBazaarSignaturesForHashes(input: {
  hashes: string[];
  apiKey: string;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}): Promise<Map<string, string>> {
  const byHash = new Map<string, string>();
  const unique = [...new Set(input.hashes.map((h) => h.trim().toLowerCase()).filter(Boolean))];
  for (const hash of unique.slice(0, MAX_ASSOCIATED_FILE_FAMILY_LOOKUPS)) {
    if (input.signal?.aborted) break;
    const signature = await lookupMalwareBazaarSignature({
      hash,
      apiKey: input.apiKey,
      fetch: input.fetch,
      signal: input.signal,
    });
    if (signature) byHash.set(hash, signature);
  }
  return byHash;
}

/** Unscored claim carrying associated file hashes (+ optional family labels). */
export function buildAssociatedFileContextClaim(input: {
  subjectType: IndicatorType;
  subjectValue: string;
  files: Array<{ hash: string; type: IndicatorType; observedAt?: string }>;
  /** hash → MalwareBazaar (or similar) family label */
  familyByHash?: Map<string, string>;
  externalIdPrefix?: string;
}): NormalizedClaim | null {
  if (input.files.length === 0) return null;
  const now = new Date().toISOString();
  const families = [
    ...new Set(
      [...(input.familyByHash?.values() ?? [])].map((f) => f.trim()).filter(Boolean)
    ),
  ].slice(0, 6);

  const fileLines = input.files.map((file) =>
    formatAssociatedFileLine({
      hash: file.hash,
      observedAt: file.observedAt,
      family: input.familyByHash?.get(file.hash.toLowerCase()),
    })
  );

  return {
    externalId: `${input.externalIdPrefix ?? "otx:associated_files"}:${input.subjectType}:${input.subjectValue}`,
    indicatorType: input.subjectType,
    indicatorValue: input.subjectValue,
    claimType: "document_reference",
    claimSummary:
      fileLines.length === 1
        ? `${fileLines[0]} — co-occurrence context, not a verdict on this indicator`
        : `Associated files (${fileLines.length}): ${fileLines.join("; ")} — co-occurrence context, not a verdict on this indicator`,
    sourceConfidence: 0.4,
    observedAt: input.files[0]?.observedAt ?? now,
    assertedAt: now,
    signal: "neutral",
    hints: {
      associatedIndicators: input.files.map((file) => {
        const family = input.familyByHash?.get(file.hash.toLowerCase())?.trim();
        return {
          type: file.type,
          value: file.hash,
          relation: OTX_ASSOCIATED_FILE_RELATION,
          ...(file.observedAt ? { observedAt: file.observedAt } : {}),
          ...(family ? { malwareFamily: family } : {}),
        };
      }),
      ...(families.length > 0 ? { malwareFamilies: families } : {}),
    },
  };
}

/** One analyst/agent-facing line: hash · date · family (when known). */
export function formatAssociatedFileLine(input: {
  hash: string;
  observedAt?: string;
  family?: string | null;
}): string {
  const short =
    input.hash.length > 16
      ? `${input.hash.slice(0, 12)}…${input.hash.slice(-8)}`
      : input.hash;
  const date = formatAssociatedFileDate(input.observedAt);
  const family = input.family?.trim();
  const parts = [
    `Associated file ${short}`,
    date ? `seen ${date}` : null,
    family ? family : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function formatAssociatedFileDate(observedAt: string | undefined): string | null {
  if (!observedAt?.trim()) return null;
  const day = observedAt.trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : observedAt.trim();
}

/** Expand an associated-files claim into assessment / brief bullets. */
export function associatedFileAssessmentBullets(
  claim: NormalizedClaim
): string[] {
  if (claim.claimType !== "document_reference") return [];
  const peers = claim.hints?.associatedIndicators ?? [];
  if (peers.length === 0) return [];

  return peers.map((peer) => {
    const line = formatAssociatedFileLine({
      hash: peer.value,
      observedAt: peer.observedAt ?? claim.observedAt,
      family: peer.malwareFamily ?? null,
    });
    return `${line} — co-occurrence context, not a verdict on this indicator`;
  });
}
