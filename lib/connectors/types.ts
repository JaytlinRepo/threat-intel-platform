// Connector framework — production-shape adapter interface that every
// IntegrationKind implements. Each adapter knows how to talk to one vendor:
// what to authenticate with, how to fetch (or receive), how to normalize the
// vendor's payload into the platform's Indicator + Evidence + Disposition
// shapes, and how to rate-limit itself.
//
// The runtime that drives adapters (scheduler, retries, backpressure) is
// pluggable. In the prototype it's a synchronous in-process runner so we can
// land claims into the Zustand store. In production it's Inngest / BullMQ /
// Cloudflare-Cron firing the same adapter contract.
//
// Per-tenant by construction: every adapter call carries a tenantId. The
// adapter never aggregates across tenants — caller is responsible for
// invoking with one tenant's config at a time.

import type {
  AssetCriticality,
  AssetExposure,
  AssetKind,
  BypassCause,
  ClaimType,
  DispositionOutcome,
  Indicator,
  IndicatorType,
  IntegrationKind,
} from "../types";

// Single normalized record from the vendor — what the platform's ingest
// layer expects. Each one becomes (at most) one Indicator + one Evidence
// row, idempotent on the (tenantId, sourceId, externalId) tuple.
export interface NormalizedClaim {
  /** Vendor's stable record id. Drives idempotency: re-pulling the same id
   *  updates the existing record instead of creating a duplicate. */
  externalId: string;
  /** Indicator type the vendor reports. */
  indicatorType: IndicatorType;
  /** Indicator value (IP, domain, hash, etc.). */
  indicatorValue: string;
  /** What the vendor is claiming about it. */
  claimType: ClaimType;
  /** Short human summary of the claim — what the vendor said. */
  claimSummary: string;
  /** Vendor's reported confidence, normalized to 0..1. */
  sourceConfidence: number;
  /** ISO timestamp the vendor first observed the artifact. */
  observedAt: string;
  /** ISO timestamp the vendor made this assertion (may equal observedAt). */
  assertedAt: string;
  /** "supporting" (this is bad), "contradicting" (vendor retracted),
   *  "neutral" (descriptive, e.g. mass-scanner classification with no
   *  malicious assertion). */
  signal: "supporting" | "contradicting" | "neutral";
  /** Indicator-level hints the vendor surfaced — picked up downstream when
   *  upserting the Indicator row. */
  hints?: {
    isMassScanner?: boolean;
    tags?: string[];
    threatGroupIds?: string[];
    mitreTechniques?: string[];
    /** VirusTotal entity metadata (network_telemetry claims). */
    vtMetadata?: import("./virustotal-enrichment").VirusTotalEntityMetadata;
    /** Linked IOCs from vendor relationships (passive_dns, associated files, …). */
    associatedIndicators?: Array<{
      type: IndicatorType;
      value: string;
      relation?: string;
      /** When the association was observed (e.g. OTX /malware `date`). */
      observedAt?: string;
      /** Optional family/tool label for this peer (context only). */
      malwareFamily?: string;
    }>;
    /**
     * Contextual malware family labels (e.g. MalwareBazaar signature on an
     * OTX-associated file). Display / association UI only — not a scored
     * `malware_association` claim.
     */
    malwareFamilies?: string[];
    /**
     * Pipeline probes completed while building this claim (e.g.
     * `otx_associated_files_v1`). Lets Lookup recover sessions enriched before
     * a feature existed without re-pulling forever when the probe found nothing.
     */
    enrichmentProbes?: string[];
    /** AbuseIPDB verbose check payload (reputation / network / report claims). */
    abuseipdb?: import("./abuseipdb-types").AbuseIPDBIndicatorContext;
    /** Vendor IOC bundles tied to CVE exploitation context. */
    cveLinks?: Array<{
      cveId: string;
      relationshipType: import("../types").IndicatorCveRelationshipType;
      confidence?: number;
      context?: string;
      caseId?: string;
    }>;
  };
}

/** Per-partner SIEM encounter row — what D&R pull adapters emit for
 *  consortium hub rollups. Upserted idempotently on externalId.
 *  Ingest also synthesizes network_telemetry evidence via ingest-scoring
 *  (see apply-workspace-observation-scoring.ts).
 *  firstObservedAt is persisted in client store today; DB persistence lands
 *  when workspace_observations is added to the tenant schema. */
export interface NormalizedWorkspaceObservation {
  /** Stable id for this workspace + indicator + pull window. */
  externalId: string;
  workspaceId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  observed: boolean;
  encounterCount: number;
  firstObservedAt?: string;
  lastObservedAt?: string;
  dispositionOutcome?: DispositionOutcome;
  /** Vendor-native bypass / failure code — mapped in ingest when persisting
   *  full Disposition rows; optional metadata on observations. */
  nativeBypassCause?: string;
}

export interface AdapterContext {
  /** Per-tenant scoping. Every adapter call carries this. */
  tenantId: string;
  /** Per-tenant authentication material. Production fetches this from the
   *  encrypted secret store; prototype reads it from localStorage / the
   *  configured Integration row. The shape is adapter-specific (each kind
   *  knows what its config looks like). */
  config: Record<string, unknown>;
  /** ISO timestamp of the last successful pull, if any. Adapters use this
   *  for incremental sync where the vendor supports it (?since=...). */
  lastPullAt?: string;
  /** Cooperative cancellation — caller can cancel a long-running pull. */
  signal?: AbortSignal;
  /** Consortium hub — partner workspace this connector belongs to. */
  workspaceId?: string;
  /** Inventory values to search for during D&R telemetry pulls. */
  inventoryIndicators?: Array<Pick<Indicator, "type" | "value">>;
  /** Native vendor bypass codes → platform taxonomy (from Integration row). */
  bypassCauseMapping?: Record<string, BypassCause>;
  /** Injectable HTTP client — used by contract tests with mocked vendor payloads. */
  fetch?: typeof fetch;
  /** Skip shared vendor cache and call live APIs (manual refresh). */
  bypassVendorCache?: boolean;
}

/** CMDB / asset inventory row — organizational context layer ingest. */
export interface NormalizedTenantAsset {
  externalId: string;
  name: string;
  kind: AssetKind;
  exposure: AssetExposure;
  criticality: AssetCriticality;
  businessService: string;
  matchKeys: string[];
}

export interface AdapterResult {
  /** Normalized claims produced by this pull. May be empty (no new data). */
  claims: NormalizedClaim[];
  /** Partner-workspace encounter rows (D&R / SIEM pulls). */
  workspaceObservations?: NormalizedWorkspaceObservation[];
  /** Tenant asset inventory rows (CMDB / cloud asset pulls). */
  tenantAssets?: NormalizedTenantAsset[];
  /** ISO timestamp of the latest record in `claims` — caller stores this as
   *  the next `lastPullAt`. Optional; when omitted, caller uses now. */
  newestObservedAt?: string;
  /** Vendor quota usage when available, 0..1. Surfaced in the UI. */
  quotaUsedPct?: number;
  /** True when every vendor call this pull made was served from the shared
   *  VendorEnrichmentCache rather than a live API call — lets callers (e.g.
   *  the ingest vendor-budget gate) avoid counting cache hits as live spend. */
  fromCache?: boolean;
  /** fetchedAt of the cache hit, when fromCache is true. */
  libraryFetchedAt?: string;
}

export type AdapterPullOutput =
  | "claims"
  | "workspace_observations"
  | "tenant_assets"
  | "both";

export interface AdapterDescriptor {
  kind: IntegrationKind;
  vendor: string;
  displayName: string;
  /** What this adapter's pull() produces. Drives the connector UI. */
  pullOutput?: AdapterPullOutput;
  /** Auth shape the UI's "Configure" flow renders. Each field becomes an
   *  input on the credential form. */
  authFields: AdapterAuthField[];
  /** Default poll interval (minutes). Vendor's published rate limit ceiling
   *  rounded down to a safe value. UI can let admins tighten this. */
  defaultPollIntervalMinutes: number;
}

export interface AdapterAuthField {
  /** Key under `config` the adapter expects. */
  key: string;
  label: string;
  /** "secret" fields are masked in UI + encrypted in production secret
   *  store. "text" fields are non-sensitive (e.g. endpoint hostname). */
  kind: "secret" | "text";
  helper?: string;
  /** When false (default), the field must be set for a configured connector. */
  optional?: boolean;
}

/**
 * Adapter contract — implemented once per IntegrationKind. Pull is the
 * primary direction (most CTI vendors broadcast → platform); push is
 * optional and used by D&R integrations that receive indicator-block
 * commands. Webhook receivers register their own routes and are not part
 * of this interface (they bypass the scheduler entirely).
 */
export interface Adapter {
  descriptor: AdapterDescriptor;
  pull(ctx: AdapterContext): Promise<AdapterResult>;
  /** Send a single indicator decision to the vendor (block / monitor /
   *  alert / clear). Only D&R adapters implement this. */
  push?(ctx: AdapterContext, command: PushCommand): Promise<PushResult>;
}

export interface PushCommand {
  indicatorType: IndicatorType;
  indicatorValue: string;
  action: "block" | "monitor" | "alert" | "clear";
  /** Verdict score at the time of push (for vendors that surface
   *  confidence inline). */
  verdictScore: number;
  /** For action="clear": the vendor's record id from the original push.
   *  Some vendors require this for DELETE; caller looks it up from the
   *  prior IntegrationSyncEvent and passes it through. */
  priorVendorRecordId?: string;
}

export interface PushResult {
  outcome: "accepted" | "rejected" | "duplicate";
  /** Vendor's response id (for correlation when the vendor later reports
   *  a bypass on this indicator). */
  vendorRecordId?: string;
  errorMessage?: string;
}

/**
 * Adapter-thrown errors. The runner catches these and records them on the
 * IntegrationSyncEvent so the UI surfaces "auth failed" vs "rate limited"
 * vs "vendor 5xx" distinctly.
 */
export class AdapterError extends Error {
  constructor(
    public kind: "auth" | "rate_limit" | "transient" | "permanent",
    message: string,
    public retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "AdapterError";
  }
}
