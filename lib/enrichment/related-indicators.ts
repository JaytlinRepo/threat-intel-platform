/**
 * Related-indicator extraction — passive-DNS and vendor co-occurrence peers
 * pulled from an enrichment snapshot. Shared by the lookup UI's pivot section
 * and the agent's associated-IOC tool so both read the same relationships.
 *
 * Lookup does not store a relationship graph; these are derived from the
 * vendor claims already on the session.
 */

import { virustotalContextFromEnrichment } from "./virustotal-display";
import type { EnrichmentResult } from "./types";
import type { IndicatorType } from "@/lib/types";

export const MAX_RELATED_INDICATORS = 12;

export type RelatedIndicator = {
  type: IndicatorType;
  value: string;
  /** Where the relationship came from (vendor kind or "virustotal_passive_dns"). */
  source: string;
  observedAt?: string;
  /** Vendor-provided relationship label, when available. */
  relation?: string;
};

/** Deep link to the vendor's full relationship graph for this indicator. */
export function virustotalRelationsUrl(
  indicatorType: IndicatorType,
  value: string
): string | undefined {
  const encoded = encodeURIComponent(value);
  switch (indicatorType) {
    case "ip":
      return `https://www.virustotal.com/gui/ip-address/${encoded}/relations`;
    case "domain":
      return `https://www.virustotal.com/gui/domain/${encoded}/relations`;
    case "hash_sha256":
    case "hash_md5":
      return `https://www.virustotal.com/gui/file/${encoded}/relations`;
    case "url":
      return `https://www.virustotal.com/gui/url/${encoded}/details`;
    default:
      return undefined;
  }
}

function looksLikeIp(value: string): boolean {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(value) || /^[0-9a-fA-F:]+$/.test(value);
}

/**
 * Collect distinct related indicators for the enriched subject — VirusTotal
 * passive-DNS peers, `passive_dns` / `tls_observation` claim links,
 * associated-file hashes (`document_reference`), and co-mention pairs parsed
 * from claim summaries. Deduped by type+value; the subject itself is excluded.
 */
export function collectRelatedIndicators(enrichment: EnrichmentResult): RelatedIndicator[] {
  const seen = new Set<string>();
  const peers: RelatedIndicator[] = [];
  const subjectKey = enrichment.indicatorValue.trim().toLowerCase();

  const push = (peer: RelatedIndicator) => {
    const key = `${peer.type}:${peer.value.toLowerCase()}`;
    if (peer.value.trim().toLowerCase() === subjectKey) return;
    if (seen.has(key)) return;
    seen.add(key);
    peers.push(peer);
  };

  const vtContext = virustotalContextFromEnrichment(enrichment, []);
  for (const peer of vtContext?.peers ?? []) {
    push({
      type: peer.type,
      value: peer.value,
      observedAt: peer.observedAt,
      source: "virustotal_passive_dns",
      relation: "passive DNS",
    });
  }

  for (const source of enrichment.sources) {
    // Associated-file claims can land on `empty` when they are the only OTX
    // row (no pulses) — still collect peers for the graph / pivots.
    if (source.status === "skipped" || source.status === "error") continue;
    for (const claim of source.claims) {
      // Sibling infrastructure (passive DNS / shared cert) and associated-file
      // hashes (OTX /malware → document_reference) both surface as pivots.
      const collectsAssociatedHints =
        claim.claimType === "passive_dns" ||
        claim.claimType === "tls_observation" ||
        claim.claimType === "document_reference";
      if (!collectsAssociatedHints) continue;

      for (const linked of claim.hints?.associatedIndicators ?? []) {
        push({
          type: linked.type,
          value: linked.value,
          observedAt: claim.observedAt,
          source: source.kind,
          relation: linked.relation ?? "linked",
        });
      }

      if (claim.claimType !== "passive_dns" && claim.claimType !== "tls_observation") {
        continue;
      }

      const leftRight = claim.claimSummary.match(/:\s*(.+?)\s*↔\s*(.+)$/i);
      if (leftRight) {
        const left = leftRight[1].trim();
        const right = leftRight[2].trim();
        const peerValue = left.toLowerCase() === subjectKey ? right : left;
        if (peerValue.toLowerCase() !== subjectKey) {
          push({
            type: looksLikeIp(peerValue) ? "ip" : "domain",
            value: peerValue,
            observedAt: claim.observedAt,
            source: source.kind,
            relation: "co-resolved",
          });
        }
      }
    }
  }

  return peers;
}
