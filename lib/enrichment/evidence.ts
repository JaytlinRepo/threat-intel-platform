import type { NormalizedClaim } from "../connectors/types";
import { externalEvidenceId } from "../external-evidence-id";
import { canonicalizeNormalizedClaim } from "../indicator-normalize";
import { sourceIdForKind } from "../integration-catalog";
import { CORPUS_ID_TO_KIND } from "../platform-corpus/types";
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
    const evId = externalEvidenceId(claim.externalId);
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
 *  The platform-corpus namespace (`corpus:<id>:...`) is handled separately in
 *  `kindFromClaimExternalId` because its kind lives in the SECOND segment, not
 *  the `corpus` prefix — see CORPUS_ID_TO_KIND. (It was previously unmapped
 *  everywhere, which silently dropped every Class-A corpus claim; decisions.md §45.) */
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

/** Infer integration kind from a normalized claim externalId.
 *  `corpus:<corpusId>:...` claims (feodo/urlhaus/threatfox/malwarebazaar/openphish/
 *  tor_exit) carry their kind in the second segment and resolve via CORPUS_ID_TO_KIND;
 *  everything else keys off the leading prefix. */
export function kindFromClaimExternalId(externalId: string): IntegrationKind | null {
  const segments = externalId.split(":");
  if (segments[0] === "corpus") {
    return CORPUS_ID_TO_KIND[segments[1] as keyof typeof CORPUS_ID_TO_KIND] ?? null;
  }
  return CLAIM_EXTERNAL_ID_PREFIX_TO_KIND[segments[0]] ?? null;
}
