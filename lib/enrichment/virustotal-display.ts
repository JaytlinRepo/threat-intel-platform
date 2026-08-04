// Derive VirusTotal metadata and associated IOCs from persisted evidence or
// fresh enrichment claims for indicator detail UI.

import type { VirusTotalEntityMetadata } from "../connectors/virustotal-enrichment";
import { sourceIdForKind } from "../integration-catalog";
import type { EnrichmentResult } from "../enrichment/types";
import type { Evidence, Indicator, IndicatorType } from "../types";

export interface VirusTotalPeerIndicator {
  type: IndicatorType;
  value: string;
  observedAt?: string;
  inInventory: boolean;
  inventoryId?: string;
}

export interface VirusTotalIndicatorContext {
  metadata?: VirusTotalEntityMetadata;
  metadataSummary?: string;
  peers: VirusTotalPeerIndicator[];
}

const VT_SOURCE_ID = sourceIdForKind("virustotal");

function peerKey(type: IndicatorType, value: string): string {
  return `${type}:${value.toLowerCase()}`;
}

function peersFromIndicators(
  indicators: Indicator[],
  peers: Array<{ type: IndicatorType; value: string; observedAt?: string }>
): VirusTotalPeerIndicator[] {
  const inventoryByKey = new Map(
    indicators.map((i) => [peerKey(i.type, i.value), i.id] as const)
  );
  const inventoryByValue = new Map(
    indicators.map((i) => [i.value.toLowerCase(), i.id] as const)
  );

  const seen = new Set<string>();
  const out: VirusTotalPeerIndicator[] = [];

  for (const peer of peers) {
    const key = peerKey(peer.type, peer.value);
    if (seen.has(key)) continue;
    seen.add(key);
    const inventoryId =
      inventoryByKey.get(key) ?? inventoryByValue.get(peer.value.toLowerCase());
    out.push({
      type: peer.type,
      value: peer.value,
      observedAt: peer.observedAt,
      inInventory: Boolean(inventoryId),
      inventoryId,
    });
  }

  return out;
}

export function virustotalContextFromEvidence(
  indicatorId: string,
  indicatorValue: string,
  evidence: Evidence[],
  indicators: Indicator[]
): VirusTotalIndicatorContext | null {
  const vtEvidence = evidence.filter(
    (e) => e.subjectId === indicatorId && e.sourceId === VT_SOURCE_ID
  );
  if (vtEvidence.length === 0) return null;

  let metadataSummary: string | undefined;
  const peerRows: Array<{ type: IndicatorType; value: string; observedAt?: string }> = [];
  const subjectKey = indicatorValue.trim().toLowerCase();

  for (const ev of vtEvidence) {
    if (ev.claimType === "reputation_assertion") {
      const summary = ev.claimValue.replace(/^VT:\s*/i, "").trim();
      if (summary) {
        metadataSummary = metadataSummary ? `${metadataSummary}; ${summary}` : summary;
      }
    }
    if (ev.claimType === "network_telemetry") {
      const summary = ev.claimValue.replace(/^VirusTotal network:\s*/i, "").trim();
      if (summary) {
        metadataSummary = metadataSummary ? `${metadataSummary}; ${summary}` : summary;
      }
    }
    if (ev.claimType === "passive_dns") {
      const match = ev.claimValue.match(
        /VirusTotal resolution(?:\s*\([^)]+\))?:\s*(.+?)\s*↔\s*(\S+)/i
      );
      if (match) {
        const left = match[1].trim();
        const right = match[2].trim();
        const peerValue = left.toLowerCase() === subjectKey ? right : left;
        const peerType: IndicatorType =
          /^(\d{1,3}\.){3}\d{1,3}$/.test(peerValue) || /^[0-9a-fA-F:]+$/.test(peerValue)
            ? "ip"
            : "domain";
        peerRows.push({
          type: peerType,
          value: peerValue,
          observedAt: ev.observedAt,
        });
      }
    }
  }

  const peers = peersFromIndicators(indicators, peerRows);
  if (!metadataSummary && peers.length === 0) return null;

  return { metadataSummary, peers };
}

export function virustotalContextFromEnrichment(
  enrichment: EnrichmentResult | null,
  indicators: Indicator[]
): VirusTotalIndicatorContext | null {
  if (!enrichment) return null;

  const vtSource = enrichment.sources.find((s) => s.kind === "virustotal");
  if (!vtSource || vtSource.status !== "success" || vtSource.claims.length === 0) return null;

  let metadataSummary: string | undefined;
  const peerRows: Array<{ type: IndicatorType; value: string; observedAt?: string }> = [];

  for (const claim of vtSource.claims) {
    if (claim.claimType === "reputation_assertion") {
      const summary = claim.claimSummary.replace(/^VT:\s*/i, "").trim();
      if (summary) {
        metadataSummary = metadataSummary ? `${metadataSummary}; ${summary}` : summary;
      }
    }
    if (claim.claimType === "network_telemetry") {
      const summary = claim.claimSummary.replace(/^VirusTotal network:\s*/i, "").trim();
      if (summary) {
        metadataSummary = metadataSummary ? `${metadataSummary}; ${summary}` : summary;
      }
    }
    for (const peer of claim.hints?.associatedIndicators ?? []) {
      peerRows.push({ type: peer.type, value: peer.value, observedAt: claim.observedAt });
    }
  }

  const peers = peersFromIndicators(indicators, peerRows);
  if (!metadataSummary && peers.length === 0) return null;

  return {
    metadata: vtSource.claims.find((c) => c.hints?.vtMetadata)?.hints?.vtMetadata,
    metadataSummary,
    peers,
  };
}
