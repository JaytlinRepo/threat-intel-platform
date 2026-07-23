/**
 * Infrastructure pivot for the Lookup assessment.
 *
 * A domain/URL that only VirusTotal has an opinion on reads as a thin "N/91,
 * high" verdict with nothing tying it together. But its resolving IPs often
 * carry the real story — a ThreatFox-confirmed C2, abuse-friendly hosting, and
 * a cluster of look-alike sibling domains co-hosted on the same box. This module
 * walks one hop out (passive-DNS IP peers), enriches them cache-first, and
 * distills what it finds so the brief can pull the whole picture together.
 *
 * This is corroboration for the NARRATIVE only — it never changes the numeric
 * score. Bounded and cache-first so it stays cheap on the brief hot path.
 */

import {
  collectRelatedIndicators,
  type RelatedIndicator,
} from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { NormalizedClaim } from "@/lib/connectors/types";
import type { IndicatorType } from "@/lib/types";
import type {
  InfrastructurePivot,
  InfrastructurePivotPeer,
} from "@/lib/indicator-brief-agent-tools";

/** Enrich a related indicator. Callers pass a cache-first, unbilled enricher. */
export type PeerEnricher = (
  type: IndicatorType,
  value: string
) => Promise<EnrichmentResult>;

/** Max resolving-IP peers we walk out to (bounds latency + vendor calls). */
const MAX_PEERS = 2;

/** Second-level label + TLD of a hostname (best-effort, no PSL). */
function splitDomain(value: string): { label: string; tld: string } | null {
  const host = value.trim().toLowerCase().replace(/\.$/, "");
  if (!host || /\s/.test(host)) return null;
  const parts = host.split(".");
  if (parts.length < 2) return null;
  return { label: parts[parts.length - 2], tld: parts[parts.length - 1] };
}

/** Short lowercase alphanumeric label — the shape stealer DGA/registration
 *  scripts churn out (bluezno, criolqs, ripezvo). Descriptive color for the
 *  cluster note; the co-hosting on one IP is the load-bearing signal. */
function looksLikeRandomLabel(label: string): boolean {
  return /^[a-z0-9]{5,12}$/.test(label);
}

/** Curated, high-trust malware attribution (ThreatFox family + malware type).
 *  These claim summaries are already analyst-readable, so we surface them
 *  verbatim, deduped. Contradicted rows are dropped. */
function curatedAttribution(claims: NormalizedClaim[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const claim of claims) {
    if (claim.claimType !== "malware_association") continue;
    if (claim.signal === "contradicting") continue;
    const summary = claim.claimSummary.trim();
    const key = summary.toLowerCase();
    if (!summary || seen.has(key)) continue;
    seen.add(key);
    out.push(summary);
  }
  return out.slice(0, 4);
}

/** Top reputation lines (VT ratio, AbuseIPDB reports) that show the peer is
 *  itself bad — not the neutral network-telemetry rows. */
function reputationLines(claims: NormalizedClaim[]): string[] {
  const out: string[] = [];
  for (const claim of claims) {
    if (claim.claimType !== "reputation_assertion") continue;
    if (claim.signal === "contradicting") continue;
    const summary = claim.claimSummary.trim();
    if (summary) out.push(summary);
    if (out.length >= 2) break;
  }
  return out;
}

/** Best-effort hosting phrase (ASN + usage) from a network-telemetry row. */
function hostingLine(claims: NormalizedClaim[]): string | undefined {
  for (const claim of claims) {
    if (claim.claimType !== "network_telemetry") continue;
    const asn = claim.claimSummary.match(/AS\d+[^·|\n]*/i)?.[0]?.trim();
    const usage = claim.claimSummary.match(
      /(Data Center|Web Hosting|Transit|Bulletproof|VPN|Proxy)[^·|\n]*/i
    )?.[0]?.trim();
    const parts = [asn, usage].filter(Boolean);
    if (parts.length) return parts.join(" · ");
  }
  return undefined;
}

/** Sibling hostnames co-hosted on the peer that share the subject's TLD. */
function siblingDomainsFor(
  peerEnrichment: EnrichmentResult,
  subjectValue: string,
  subjectTld: string | null
): string[] {
  if (!subjectTld) return [];
  const subjectKey = subjectValue.trim().toLowerCase();
  const siblings: string[] = [];
  const seen = new Set<string>();
  for (const rel of collectRelatedIndicators(peerEnrichment)) {
    if (rel.type !== "domain") continue;
    const parsed = splitDomain(rel.value);
    if (!parsed || parsed.tld !== subjectTld) continue;
    const key = rel.value.trim().toLowerCase();
    if (key === subjectKey || seen.has(key)) continue;
    seen.add(key);
    siblings.push(rel.value.trim());
  }
  return siblings.slice(0, 8);
}

/**
 * Does the subject warrant a pivot? Only when it's THIN: it has malicious
 * signal from VirusTotal alone (no curated attribution of its own, no other
 * verdict-bearing source agreeing) AND there's at least one resolving IP to
 * walk out to. A domain with rich native evidence doesn't need this.
 */
export function shouldPivotForThinSubject(enrichment: EnrichmentResult): boolean {
  const hasIpPeer = collectRelatedIndicators(enrichment).some((r) => r.type === "ip");
  if (!hasIpPeer) return false;

  let virustotalSupports = false;
  const otherSupportingKinds = new Set<string>();
  for (const source of enrichment.sources) {
    if (source.status !== "success") continue;
    for (const claim of source.claims) {
      // A curated malware attribution on the subject itself means it's already
      // well-explained — not thin.
      if (claim.claimType === "malware_association" && claim.signal === "supporting") {
        return false;
      }
      if (claim.signal !== "supporting") continue;
      if (source.kind === "virustotal") virustotalSupports = true;
      else otherSupportingKinds.add(source.kind);
    }
  }

  return virustotalSupports && otherSupportingKinds.size === 0;
}

/**
 * Walk one hop out from the subject's resolving IPs and distill the pivot.
 * Returns null when nothing corroborating turns up. Peers with no supporting
 * signal are dropped so the brief isn't fed clean-IP noise.
 */
export async function buildInfrastructurePivot(
  enrichment: EnrichmentResult,
  opts: { enrichPeer: PeerEnricher; maxPeers?: number }
): Promise<InfrastructurePivot | null> {
  const subjectValue = enrichment.indicatorValue;
  const subjectTld = splitDomain(subjectValue)?.tld ?? null;

  const ipPeers: RelatedIndicator[] = collectRelatedIndicators(enrichment)
    .filter((r) => r.type === "ip")
    .sort((a, b) => (b.observedAt ?? "").localeCompare(a.observedAt ?? ""))
    .slice(0, opts.maxPeers ?? MAX_PEERS);

  const peers: InfrastructurePivotPeer[] = [];
  const clusterDomains = new Set<string>();

  for (const ip of ipPeers) {
    let peerEnrichment: EnrichmentResult;
    try {
      peerEnrichment = await opts.enrichPeer("ip", ip.value);
    } catch {
      continue;
    }
    const claims = peerEnrichment.claims;
    const attribution = curatedAttribution(claims);
    const reputation = reputationLines(claims);
    if (attribution.length === 0 && reputation.length === 0) continue;

    const siblings = siblingDomainsFor(peerEnrichment, subjectValue, subjectTld);
    for (const s of siblings) clusterDomains.add(s);

    peers.push({
      value: ip.value,
      observedAt: ip.observedAt,
      curatedAttribution: attribution,
      reputation,
      hosting: hostingLine(claims),
      siblingDomains: siblings,
    });
  }

  if (peers.length === 0) return null;

  let siblingCluster: InfrastructurePivot["siblingCluster"];
  if (subjectTld && clusterDomains.size >= 2) {
    const domains = [subjectValue, ...clusterDomains];
    const randomShare = [...clusterDomains].filter((d) => {
      const parsed = splitDomain(d);
      return parsed ? looksLikeRandomLabel(parsed.label) : false;
    }).length;
    const patternNote =
      randomShare >= 2
        ? `${domains.length} short look-alike .${subjectTld} domains share this hosting — consistent with disposable, machine-registered infrastructure`
        : `${domains.length} .${subjectTld} domains share this hosting`;
    siblingCluster = { tld: subjectTld, domains: domains.slice(0, 10), patternNote };
  }

  return { peers, siblingCluster };
}

/**
 * Render the pivot as analyst-voice bullets for the deterministic brief (the
 * fallback when Azure synthesis is unavailable), so that path also pulls the
 * infrastructure story together instead of stopping at the thin VT line.
 */
export function infrastructurePivotBullets(pivot: InfrastructurePivot): string[] {
  const bullets: string[] = [];
  for (const peer of pivot.peers) {
    if (peer.curatedAttribution.length > 0) {
      bullets.push(
        `Resolves to ${peer.value}, a confirmed ${peer.curatedAttribution.join("; ")}.`
      );
    } else if (peer.reputation.length > 0) {
      bullets.push(`Resolves to ${peer.value} — ${peer.reputation[0]}.`);
    }
    if (peer.hosting) {
      bullets.push(`${peer.value} is hosted on ${peer.hosting}.`);
    }
  }
  if (pivot.siblingCluster) {
    bullets.push(
      `${pivot.siblingCluster.patternNote}: ${pivot.siblingCluster.domains
        .slice(0, 6)
        .join(", ")}.`
    );
  }
  return bullets;
}
