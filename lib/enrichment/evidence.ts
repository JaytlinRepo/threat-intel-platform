import type { NormalizedClaim } from "../connectors/types";
import { canonicalizeNormalizedClaim } from "../indicator-normalize";
import { sourceIdForKind } from "../integration-catalog";
import type { Evidence, IntegrationKind } from "../types";

/** Map vendor claims to Evidence rows for a known indicator (submit path). */
export function claimsToEvidence(
  claims: NormalizedClaim[],
  indicatorId: string,
  kindForClaim: (claim: NormalizedClaim) => IntegrationKind
): Evidence[] {
  const now = new Date().toISOString();
  const seen = new Set<string>();

  return claims.flatMap((rawClaim) => {
    const claim = canonicalizeNormalizedClaim(rawClaim);
    const kind = kindForClaim(claim);
    const evId = `ev_ext_${claim.externalId.replace(/[^a-z0-9]+/gi, "_")}`;
    if (seen.has(evId)) return [];
    seen.add(evId);

    return [
      {
        id: evId,
        subjectId: indicatorId,
        subjectKind: "indicator",
        claimType: claim.claimType,
        claimValue: claim.claimSummary,
        sourceId: sourceIdForKind(kind),
        sourceConfidence: claim.sourceConfidence,
        observedAt: claim.observedAt,
        assertedAt: claim.assertedAt,
        isTransitive: false,
        chainOfCustody: [{ at: now, by: sourceIdForKind(kind), action: "enriched" }],
        signal: claim.signal,
      },
    ];
  });
}

/** Vendor-enrichment externalId prefix → integration kind. A connector that
 *  emits a claim whose externalId prefix is absent here has its claim silently
 *  dropped by `vendorClaimsFromEnrichment`, so it never becomes evidence
 *  (see tests/enrichment-wiring-consistency.test.ts for the coverage guard).
 *  NOTE: the platform-corpus namespace (`corpus:*`) is deliberately NOT here —
 *  those claims route through a separate path, not this vendor-evidence map. */
export const CLAIM_EXTERNAL_ID_PREFIX_TO_KIND: Readonly<Record<string, IntegrationKind>> = {
  greynoise: "greynoise",
  abuseipdb: "abuseipdb",
  virustotal: "virustotal",
  mandiant: "mandiant",
  recordedfuture: "recorded_future",
  shodan: "shodan",
  otx: "alienvault_otx",
  abusech: "abuse_ch",
  misp: "misp",
  rdap: "rdap",
  crtsh: "crt_sh",
  openphish: "openphish",
  gsb: "google_safe_browsing",
  circlhashlookup: "circl_hashlookup",
  hatchingtriage: "hatching_triage",
};

/** Infer integration kind from normalized claim externalId prefix. */
export function kindFromClaimExternalId(externalId: string): IntegrationKind | null {
  const prefix = externalId.split(":")[0];
  return CLAIM_EXTERNAL_ID_PREFIX_TO_KIND[prefix] ?? null;
}
