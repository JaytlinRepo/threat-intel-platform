// Structured vendor enrichment facts for the indicator brief agent.

import type { EnrichmentResult } from "./enrichment/types";
import type { ExternalSourceLink } from "./vendor-intel-snapshot";
import { isHashIndicatorType } from "./scoring-hash";
import type { IndicatorType, IntegrationKind } from "./types";
import { associatedFileAssessmentBullets } from "./enrichment/associated-file-context";

export interface VendorEnrichmentBriefFact {
  vendor: string;
  kind: IntegrationKind;
  status: string;
  summary: string;
  details: string[];
  sourceHref?: string;
}

export function shodanGuiUrl(ip: string): string | undefined {
  const trimmed = ip.trim();
  if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed)) return undefined;
  return `https://www.shodan.io/host/${encodeURIComponent(trimmed)}`;
}

export function otxGuiUrl(type: IndicatorType, value: string): string | undefined {
  const map: Partial<Record<IndicatorType, string>> = {
    ip: "IPv4",
    domain: "domain",
    url: "url",
    hash_md5: "FileHash-MD5",
    hash_sha256: "FileHash-SHA256",
  };
  const otxType = map[type];
  if (!otxType) return undefined;
  return `https://otx.alienvault.com/indicator/${otxType}/${encodeURIComponent(value.trim())}`;
}

export function threatFoxGuiUrl(externalId: string): string | undefined {
  const match = externalId.match(/abusech:threatfox:(\d+)/);
  if (!match) return undefined;
  return `https://threatfox.abuse.ch/ioc/${match[1]}/`;
}

export function vendorSourceHref(
  kind: IntegrationKind,
  indicatorType: IndicatorType,
  indicatorValue: string,
  externalId?: string
): string | undefined {
  switch (kind) {
    case "shodan":
      return shodanGuiUrl(indicatorValue);
    case "alienvault_otx":
      return otxGuiUrl(indicatorType, indicatorValue);
    case "abuse_ch":
      if (externalId?.includes("threatfox")) {
        return threatFoxGuiUrl(externalId);
      }
      if (indicatorType === "url") {
        return `https://urlhaus.abuse.ch/url/${encodeURIComponent(indicatorValue)}/`;
      }
      if (isHashIndicatorType(indicatorType)) {
        return `https://bazaar.abuse.ch/browse.php?search=hash%3A${encodeURIComponent(indicatorValue)}`;
      }
      return "https://threatfox.abuse.ch/";
    default:
      return undefined;
  }
}

export function buildVendorEnrichmentBriefFacts(
  enrichment: EnrichmentResult | null | undefined,
  indicatorType: IndicatorType,
  indicatorValue: string
): VendorEnrichmentBriefFact[] {
  if (!enrichment?.sources?.length) return [];

  const facts: VendorEnrichmentBriefFact[] = [];

  for (const source of enrichment.sources) {
    if (source.status !== "success" || source.claims.length === 0) continue;

    const details: string[] = [];
    for (const claim of source.claims) {
      if (claim.claimType === "document_reference") {
        for (const line of associatedFileAssessmentBullets(claim)) {
          details.push(line);
        }
        continue;
      }
      const cleaned = claim.claimSummary
        .replace(new RegExp(`^${source.displayName}:\\s*`, "i"), "")
        .trim();
      if (cleaned) details.push(cleaned);
    }

    const capped = details.slice(0, 8);
    const externalId = source.claims[0]?.externalId;
    const summary =
      capped[0] ??
      source.message ??
      `${source.displayName} returned ${source.claims.length} claim${source.claims.length === 1 ? "" : "s"}.`;

    facts.push({
      vendor: source.displayName,
      kind: source.kind,
      status: source.status,
      summary,
      details: capped.length > 1 ? capped.slice(1) : [],
      sourceHref: vendorSourceHref(source.kind, indicatorType, indicatorValue, externalId),
    });
  }

  return facts;
}

export function vendorEnrichmentSourceLinks(
  facts: VendorEnrichmentBriefFact[]
): ExternalSourceLink[] {
  const out: ExternalSourceLink[] = [];
  const seen = new Set<string>();
  for (const fact of facts) {
    if (!fact.sourceHref || seen.has(fact.kind)) continue;
    seen.add(fact.kind);
    out.push({ name: fact.vendor, href: fact.sourceHref });
  }
  return out;
}
