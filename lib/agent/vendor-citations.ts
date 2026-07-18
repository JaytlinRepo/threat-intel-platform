// Vendor source links for agent answers. When a deterministic reply uses vendor
// data (ThreatFox IOCs, VirusTotal reputation, OTX pulses…), surface those
// vendors as citation bubbles too — same footer as web citations, so the
// analyst can jump to the source that backed the claim.

import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType, IntegrationKind } from "@/lib/types";
import { otxGuiUrl, vendorSourceHref } from "@/lib/vendor-enrichment-brief";
import { abuseipdbGuiUrl, virustotalGuiUrl } from "@/lib/vendor-intel-snapshot";
import type { AgentWebCitation } from "./types";

/** Vendor's public page for an indicator, or undefined when the vendor has none. */
function vendorIndicatorUrl(
  kind: IntegrationKind,
  type: IndicatorType,
  value: string,
  externalId?: string
): string | undefined {
  switch (kind) {
    case "virustotal":
      return virustotalGuiUrl(value);
    case "abuseipdb":
      return abuseipdbGuiUrl(value);
    case "greynoise":
      return type === "ip"
        ? `https://viz.greynoise.io/ip/${encodeURIComponent(value.trim())}`
        : undefined;
    case "alienvault_otx":
      return otxGuiUrl(type, value);
    default:
      // shodan, abuse_ch (ThreatFox / URLhaus / MalwareBazaar) — handled here.
      return vendorSourceHref(kind, type, value, externalId);
  }
}

/** ThreatFox family page — the source behind a malware-recency answer. */
export function threatFoxFamilyCitation(
  familyId: string,
  printable: string
): AgentWebCitation {
  return {
    title: `ThreatFox · ${printable}`,
    url: `https://threatfox.abuse.ch/browse/malware/${encodeURIComponent(familyId)}/`,
    snippet: `ThreatFox tracked IOCs for ${printable}`,
    origin: "vendor",
  };
}

/** One citation per successful vendor that returned data for this indicator. */
export function enrichmentVendorCitations(
  enrichment: EnrichmentResult | null | undefined,
  type: IndicatorType,
  value: string
): AgentWebCitation[] {
  if (!enrichment?.sources?.length) return [];
  const out: AgentWebCitation[] = [];
  const seen = new Set<string>();
  for (const source of enrichment.sources) {
    if (source.status !== "success" || source.claims.length === 0) continue;
    const externalId = source.claims[0]?.externalId;
    const url = vendorIndicatorUrl(source.kind, type, value, externalId);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      title: `${source.displayName} · ${value}`,
      url,
      origin: "vendor",
    });
  }
  return out;
}
