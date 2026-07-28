/**
 * Malware-family and CVE associations for an indicator, pulled from the evidence
 * already in its enrichment — ThreatFox / MalwareBazaar `malware_association`
 * claims, contextual family labels on associated-file `document_reference`
 * claims (OTX → MalwareBazaar), and platform CVE references.
 */

import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";

export interface MalwareAssociation {
  family: string;
  /** The raw claim summary that named it (e.g. "ThreatFox: botnet_cc · Cobalt Strike"). */
  detail: string;
  /**
   * True when the family came from an associated file / co-occurrence path
   * (context only — not a scored attribution that this IOC *is* that malware).
   */
  contextual?: boolean;
}

export interface CveAssociation {
  cveId: string;
  /** Compact human line: "CVE-2023-1234 (CRITICAL) · CISA KEV". */
  detail: string;
}

export interface IndicatorAssociations {
  malwareFamilies: MalwareAssociation[];
  cves: CveAssociation[];
}

function allClaims(enrichment: EnrichmentResult): NormalizedClaim[] {
  const direct = enrichment.claims ?? [];
  const fromSources = (enrichment.sources ?? []).flatMap((source) => source.claims ?? []);
  return [...direct, ...fromSources];
}

/** "ThreatFox: botnet_cc · Cobalt Strike (confidence 75%)" → "Cobalt Strike". */
export function parseMalwareFamilyFromSummary(summary: string): string | null {
  const afterDot = summary.includes("·") ? summary.slice(summary.lastIndexOf("·") + 1) : summary;
  const family = afterDot
    .replace(/\(confidence[^)]*\)/i, "")
    .replace(/^\s*(?:ThreatFox|MalwareBazaar|abuse\.ch)\s*:?\s*/i, "")
    .replace(/\bsample\b/i, "")
    .trim();
  if (family.length === 0 || family.length > 60) return null;
  // Reject the threat-type token alone (e.g. "botnet_cc") — it's not a family.
  if (/^[a-z]+_[a-z]+$/.test(family)) return null;
  return family;
}

export function extractIndicatorAssociations(
  enrichment: EnrichmentResult | null | undefined
): IndicatorAssociations {
  if (!enrichment) return { malwareFamilies: [], cves: [] };

  const byFamily = new Map<string, MalwareAssociation>();

  const remember = (row: MalwareAssociation) => {
    const key = row.family.toLowerCase();
    const existing = byFamily.get(key);
    // Prefer a scored attribution over a contextual co-occurrence label.
    if (existing && !existing.contextual && row.contextual) return;
    if (!existing || (existing.contextual && !row.contextual)) {
      byFamily.set(key, row);
    }
  };

  for (const claim of allClaims(enrichment)) {
    if (claim.claimType === "malware_association") {
      const family = parseMalwareFamilyFromSummary(claim.claimSummary);
      if (family) {
        remember({ family, detail: claim.claimSummary, contextual: false });
      }
      continue;
    }

    // Associated-file context (OTX /malware → MalwareBazaar labels): unscored.
    if (
      claim.claimType === "document_reference" &&
      (claim.hints?.malwareFamilies?.length ?? 0) > 0
    ) {
      for (const family of claim.hints!.malwareFamilies!) {
        const trimmed = family.trim();
        if (!trimmed) continue;
        remember({
          family: trimmed,
          detail: claim.claimSummary,
          contextual: true,
        });
      }
    }
  }

  const cves: CveAssociation[] = (enrichment.cveReferences ?? []).map((snapshot) => {
    const severity = snapshot.nvd?.cvssV3Severity ? ` (${snapshot.nvd.cvssV3Severity})` : "";
    const kev = snapshot.kev ? " · CISA KEV" : "";
    return { cveId: snapshot.cveId, detail: `${snapshot.cveId}${severity}${kev}` };
  });

  return { malwareFamilies: [...byFamily.values()], cves };
}

export function hasIndicatorAssociations(associations: IndicatorAssociations): boolean {
  return associations.malwareFamilies.length > 0 || associations.cves.length > 0;
}
