import type { NormalizedClaim } from "../connectors/types";
import { externalEvidenceId } from "../external-evidence-id";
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

/** Infer integration kind from normalized claim externalId prefix. */
export function kindFromClaimExternalId(externalId: string): IntegrationKind | null {
  const prefix = externalId.split(":")[0];
  const map: Record<string, IntegrationKind> = {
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
  };
  return map[prefix] ?? null;
}
