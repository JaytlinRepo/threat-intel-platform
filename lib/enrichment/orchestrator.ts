// On-submit / on-demand enrichment — queries configured vendor APIs for one
// indicator and returns normalized claims. Presents resources, not rulings:
// each source's raw claim is surfaced separately for the analyst to weigh.

import { getAdapter } from "../connectors/registry";
import type { NormalizedClaim } from "../connectors/types";
import type { ClaimType, IndicatorType, IntegrationKind } from "../types";
import { applicableEnrichmentKinds } from "./applicable-kinds";
import { enrichmentConfigForKind, hasAdapterCredentials } from "./credentials";
import { buildEnrichmentPullConfig } from "./pull-config";
import {
  cachedCveReferences,
  collectCveIdsFromClaims,
  resolveCveReferences,
} from "./cve-references";
import type { EnrichmentResult, EnrichmentSourceResult } from "./types";
import type { Integration } from "../types";
import {
  canonicalizeNormalizedClaim,
  indicatorValuesMatch,
  normalizeIndicatorValue,
} from "../indicator-normalize";
import { userFacingError } from "../user-facing-errors";
import {
  planVendorEnrichmentTools,
  type EnrichmentToolPlanMode,
} from "./vendor-tools";
import { displayableClaimsForVendorUi } from "./vendor-display";
import { enrichmentSourceTimeoutMs } from "./source-timeout";
import { readVendorEnrichmentCacheStale } from "./cache";
import {
  buildAssociatedFileContextClaim,
  fetchOtxAssociatedFileHashes,
  lookupMalwareBazaarSignaturesForHashes,
  stampOtxAssociatedFilesProbe,
} from "./associated-file-context";
import { platformEnvCredentialsForKind } from "../server/tenant-credentials";

export { applicableEnrichmentKinds } from "./applicable-kinds";
export {
  planVendorEnrichmentTools,
  vendorEnrichmentToolsForType,
  type EnrichmentToolPlan,
  type EnrichmentToolPlanMode,
  type VendorEnrichmentToolDef,
} from "./vendor-tools";

export interface EnrichIndicatorInput {
  tenantId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  /** Used when resolveCredentials is omitted (client prototype / tests). */
  integrations?: Integration[];
  /** Server-side tenant vault — when set, overrides browser localStorage creds. */
  resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
  signal?: AbortSignal;
  /** When true, skip the shared vendor cache and call live APIs. */
  bypassCache?: boolean;
  /** Situational tool plan — standard (default), comprehensive, or targeted. */
  toolPlanMode?: EnrichmentToolPlanMode;
  /** Explicit vendor tools when toolPlanMode is targeted. */
  targetKinds?: IntegrationKind[];
}

async function enrichFromSourceWithTimeout(
  kind: IntegrationKind,
  input: Parameters<typeof enrichFromSource>[1]
): Promise<EnrichmentSourceResult> {
  const timeoutMs = enrichmentSourceTimeoutMs(kind);
  // Own AbortController so a timed-out vendor call is actually cancelled —
  // not just abandoned to keep downloading in the background — while still
  // honoring an externally-passed signal (e.g. the caller cancelling the
  // whole lookup).
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  input.signal?.addEventListener("abort", onExternalAbort);
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const timedOut = new Promise<EnrichmentSourceResult>((resolve) => {
    controller.signal.addEventListener("abort", () => {
      const adapter = getAdapter(kind);
      resolve({
        kind,
        displayName: adapter?.descriptor.displayName ?? kind,
        vendor: adapter?.descriptor.vendor ?? kind,
        status: "error",
        claims: [],
        message: `No response after ${Math.round(timeoutMs / 1000)}s — vendor may be slow or unreachable.`,
      });
    });
  });

  try {
    const result = await Promise.race([
      enrichFromSource(kind, { ...input, signal: controller.signal }),
      timedOut,
    ]);
    if (
      result.status === "error" &&
      kind === "alienvault_otx" &&
      /No response after/i.test(result.message ?? "")
    ) {
      try {
        const stale = await staleLibrarySourceResult(kind, input);
        if (stale) return stale;
      } catch {
        // Best-effort last-known-good: a vendor-library read failure (transient
        // Postgres error) must not sink the whole multi-vendor enrichment — the
        // caller Promise.all would reject and discard every other source's
        // result. Fall through to the timeout result instead.
      }
    }
    return result;
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onExternalAbort);
  }
}

function otxTypeForIndicator(type: IndicatorType, value: string): string | null {
  if (type === "ip") return value.includes(":") ? "IPv6" : "IPv4";
  if (type === "domain") return "domain";
  if (type === "url") return "url";
  return null;
}

/** Backfill OTX /malware peers onto a stale library row (timeout fallback). */
async function backfillOtxAssociatedFilesOnStaleClaims(input: {
  claims: NormalizedClaim[];
  indicatorType: IndicatorType;
  indicatorValue: string;
  resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
  signal?: AbortSignal;
}): Promise<NormalizedClaim[]> {
  if (
    input.indicatorType === "hash_sha256" ||
    input.indicatorType === "hash_md5"
  ) {
    return stampOtxAssociatedFilesProbe(input.claims);
  }
  const otxType = otxTypeForIndicator(input.indicatorType, input.indicatorValue);
  if (!otxType) return stampOtxAssociatedFilesProbe(input.claims);

  const hasAssociated = input.claims.some(
    (c) =>
      c.claimType === "document_reference" &&
      c.externalId.startsWith("otx:associated_files:")
  );
  let claims = input.claims;
  if (!hasAssociated) {
    const otxCreds =
      input.resolveCredentials?.("alienvault_otx") ??
      platformEnvCredentialsForKind("alienvault_otx");
    const apiKey = otxCreds.apiKey?.trim();
    if (apiKey) {
      const files = await fetchOtxAssociatedFileHashes({
        otxType,
        value: input.indicatorValue,
        apiKey,
        signal: input.signal,
      });
      const fileClaim = buildAssociatedFileContextClaim({
        subjectType: input.indicatorType,
        subjectValue: input.indicatorValue,
        files,
        externalIdPrefix: "otx:associated_files",
      });
      if (fileClaim) claims = [...claims, fileClaim];
    }
  }

  const abuseCreds =
    input.resolveCredentials?.("abuse_ch") ?? platformEnvCredentialsForKind("abuse_ch");
  const labelKey = abuseCreds.apiKey?.trim();
  if (labelKey) {
    const idx = claims.findIndex(
      (c) =>
        c.claimType === "document_reference" &&
        c.externalId.startsWith("otx:associated_files:") &&
        (c.hints?.associatedIndicators?.length ?? 0) > 0 &&
        (c.hints?.malwareFamilies?.length ?? 0) === 0
    );
    if (idx >= 0) {
      const claim = claims[idx]!;
      const hashes = (claim.hints?.associatedIndicators ?? []).map((p) => p.value);
      const familyByHash = await lookupMalwareBazaarSignaturesForHashes({
        hashes,
        apiKey: labelKey,
        signal: input.signal,
      });
      if (familyByHash.size > 0) {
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
        if (rebuilt) {
          claims = [...claims];
          claims[idx] = rebuilt;
        }
      }
    }
  }

  return stampOtxAssociatedFilesProbe(claims);
}

/** Last-known-good vendor library row when live OTX (etc.) times out. */
async function staleLibrarySourceResult(
  kind: IntegrationKind,
  input: {
    indicatorType: IndicatorType;
    indicatorValue: string;
    resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
    signal?: AbortSignal;
  }
): Promise<EnrichmentSourceResult | null> {
  const adapter = getAdapter(kind);
  if (!adapter) return null;
  const stale = await readVendorEnrichmentCacheStale({
    kind,
    indicatorType: input.indicatorType,
    indicatorValue: input.indicatorValue,
    pullConfig: {},
  });
  if (!stale || stale.claims.length === 0) return null;

  let claims = stale.claims;
  if (kind === "alienvault_otx") {
    claims = await backfillOtxAssociatedFilesOnStaleClaims({
      claims,
      indicatorType: input.indicatorType,
      indicatorValue: input.indicatorValue,
      resolveCredentials: input.resolveCredentials,
      signal: input.signal,
    });
  }

  return {
    kind,
    displayName: adapter.descriptor.displayName,
    vendor: adapter.descriptor.vendor,
    status: "success",
    claims,
    message: "Served from vendor library after live timeout.",
    libraryFetchedAt: stale.fetchedAt.toISOString(),
  };
}

/** Cap CVE reference resolution so a slow NVD/EPSS feed never stalls a lookup. */
const CVE_RESOLVE_TIMEOUT_MS = 8000;

export async function enrichIndicator(input: EnrichIndicatorInput): Promise<EnrichmentResult> {
  const startedAt = Date.now();
  const value = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const toolPlan = planVendorEnrichmentTools({
    indicatorType: input.indicatorType,
    mode: input.toolPlanMode ?? "standard",
    targetKinds: input.targetKinds,
  });

  const sources = await Promise.all(
    toolPlan.selectedKinds.map((kind) =>
      enrichFromSourceWithTimeout(kind, {
        tenantId: input.tenantId,
        indicatorType: input.indicatorType,
        indicatorValue: value,
        integrations: input.integrations ?? [],
        resolveCredentials: input.resolveCredentials,
        signal: input.signal,
        bypassCache: input.bypassCache,
      })
    )
  );

  const claims = sources.flatMap((s) => s.claims);
  const filledClaimTypes = claimTypesFromClaims(claims, input.indicatorType);

  // Resolve any vendor-surfaced CVEs (e.g. Shodan) against NVD / CISA KEV / EPSS.
  // Bounded so a slow feed never blocks the lookup — fall back to cached refs.
  let cveReferences: EnrichmentResult["cveReferences"];
  const cveIds = collectCveIdsFromClaims(claims);
  if (cveIds.length > 0) {
    const cveAbortController = new AbortController();
    let cveTimer: ReturnType<typeof setTimeout> | undefined;
    cveReferences = await Promise.race([
      resolveCveReferences(cveIds, cveAbortController.signal).finally(() => {
        // Live resolution won the race — no need to keep the abort timer alive.
        clearTimeout(cveTimer);
      }),
      new Promise<ReturnType<typeof cachedCveReferences>>((resolve) => {
        cveTimer = setTimeout(() => {
          // The live NVD/EPSS fetch lost the race — abort it so it doesn't keep
          // burning vendor rate limit for a result nothing will use.
          cveAbortController.abort();
          resolve(cachedCveReferences(cveIds));
        }, CVE_RESOLVE_TIMEOUT_MS);
      }),
    ]);
  }

  return {
    indicatorType: input.indicatorType,
    indicatorValue: value,
    sources,
    claims,
    filledClaimTypes,
    ...(cveReferences && cveReferences.length > 0 ? { cveReferences } : {}),
    durationMs: Date.now() - startedAt,
    toolPlan,
  };
}

async function enrichFromSource(
  kind: IntegrationKind,
  input: {
    tenantId: string;
    indicatorType: IndicatorType;
    indicatorValue: string;
    integrations: Integration[];
    resolveCredentials?: (kind: IntegrationKind) => Record<string, string>;
    signal?: AbortSignal;
    bypassCache?: boolean;
  }
): Promise<EnrichmentSourceResult> {
  const adapter = getAdapter(kind);
  const displayName = adapter?.descriptor.displayName ?? kind;
  const vendor = adapter?.descriptor.vendor ?? kind;

  if (!adapter) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "Integration not wired yet.",
    };
  }

  // Class A corpus-first (§37): answer from Postgres when the snapshot is fresh.
  if (!input.bypassCache) {
    const { tryResolveCorpusEnrichment } = await import("@/lib/platform-corpus/resolve");
    const corpusHit = await tryResolveCorpusEnrichment({
      kind,
      indicatorType: input.indicatorType,
      indicatorValue: input.indicatorValue,
    });
    if (corpusHit) return corpusHit;
  }

  const config = input.resolveCredentials
    ? input.resolveCredentials(kind)
    : enrichmentConfigForKind(kind, input.integrations ?? []);

  const greynoiseUnauthenticated =
    kind === "greynoise" &&
    input.indicatorType === "ip" &&
    !hasAdapterCredentials(kind, config);

  if (!hasAdapterCredentials(kind, config) && !greynoiseUnauthenticated) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message:
        kind === "greynoise"
          ? "GreyNoise enrichment is not available for this lookup."
          : "Vendor enrichment is not available for this indicator right now.",
    };
  }

  const pullConfig = buildEnrichmentPullConfig(
    kind,
    input.indicatorType,
    input.indicatorValue,
    greynoiseUnauthenticated ? {} : config,
    { greynoiseUnauthenticated }
  );
  if (kind === "alienvault_otx") {
    // Optional: label OTX-associated file hashes via MalwareBazaar (context only).
    const abuseConfig = input.resolveCredentials
      ? input.resolveCredentials("abuse_ch")
      : enrichmentConfigForKind("abuse_ch", input.integrations ?? []);
    const labelKey = abuseConfig.apiKey?.trim();
    if (labelKey) {
      pullConfig.associatedFileLabelApiKey = labelKey;
    }
  }
  if (kind === "greynoise" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "GreyNoise enriches IP addresses only.",
    };
  }
  if (kind === "abuseipdb" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "AbuseIPDB enriches IP addresses only.",
    };
  }
  if (kind === "shodan" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "Shodan enriches IP addresses only.",
    };
  }
  if (kind === "abuse_ch" && !["ip", "domain", "url", "hash_sha256", "hash_md5"].includes(input.indicatorType)) {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "Abuse.ch enrichment supports IP, domain, URL, and hash indicators.",
    };
  }
  if (kind === "tor_exit" && input.indicatorType !== "ip") {
    return {
      kind,
      displayName,
      vendor,
      status: "skipped",
      claims: [],
      message: "Tor exit list applies to IP addresses only.",
    };
  }

  try {
    const result = await adapter.pull({
      tenantId: input.tenantId,
      config: pullConfig,
      signal: input.signal,
      bypassVendorCache: input.bypassCache,
    });

    const claims = result.claims
      .filter((c) =>
        indicatorValuesMatch(input.indicatorType, input.indicatorValue, c.indicatorType, c.indicatorValue)
      )
      .map((c) =>
        canonicalizeNormalizedClaim({
          ...normalizeClaimForKind(kind, c),
          indicatorValue: input.indicatorValue,
        })
      );

    const libraryFetchedAt =
      result.fromCache && result.libraryFetchedAt ? result.libraryFetchedAt : undefined;

    if (displayableClaimsForVendorUi(claims).length === 0) {
      return {
        kind,
        displayName,
        vendor,
        status: "empty",
        // Keep corpus_absence (etc.) for scoring completeness; UI hides empty.
        claims,
        message:
          claims[0]?.claimSummary ??
          (kind === "greynoise"
            ? "GreyNoise Community has no internet noise or RIOT record for this IP. Common DNS/resolver IPs often return empty — try an IP with scanning activity."
            : "Source returned no records for this indicator."),
        quotaUsedPct: result.quotaUsedPct,
        ...(libraryFetchedAt ? { libraryFetchedAt } : {}),
      };
    }

    return {
      kind,
      displayName,
      vendor,
      status: "success",
      claims,
      quotaUsedPct: result.quotaUsedPct,
      ...(libraryFetchedAt ? { libraryFetchedAt } : {}),
    };
  } catch (err) {
    return {
      kind,
      displayName,
      vendor,
      status: "error",
      claims: [],
      message: userFacingError(err, "enrichment_source", { vendorName: displayName }),
    };
  }
}

function normalizeClaimForKind(kind: IntegrationKind, claim: NormalizedClaim): NormalizedClaim {
  if (kind === "greynoise" && claim.claimType === "reputation_assertion") {
    return { ...claim, claimType: "greynoise_classification" };
  }
  return claim;
}

function claimTypesFromClaims(claims: NormalizedClaim[], type: IndicatorType): ClaimType[] {
  const set = new Set<ClaimType>();
  for (const c of claims) {
    set.add(c.claimType);
    if (c.claimType === "reputation_assertion") set.add("reputation_assertion");
    if (c.hints?.tags?.length) {
      /* tags only — no claim type */
    }
  }
  if (type === "ip" && claims.some((c) => c.claimType === "greynoise_classification")) {
    set.add("greynoise_classification");
  }
  return [...set];
}
