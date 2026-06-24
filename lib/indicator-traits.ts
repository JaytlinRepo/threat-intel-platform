// Network / registration traits for indicator header — merged from enrichment tools.

import type { AbuseIPDBIndicatorContext } from "./connectors/abuseipdb-types";
import { abuseipdbContextFromEvidence } from "./enrichment/abuseipdb-display";
import {
  virustotalContextFromEvidence,
  type VirusTotalIndicatorContext,
} from "./enrichment/virustotal-display";
import { formatCountryLabel } from "./country-codes";
import type { Evidence, Indicator, IndicatorType } from "./types";

export interface IndicatorTrait {
  id: string;
  label: string;
  value: string;
  /** ISO 3166-1 alpha-2 for country row — drives flag emoji */
  countryCode?: string;
}

/** Regional indicator symbol pair from a two-letter country code. */
export function countryFlagEmoji(code: string | undefined): string {
  if (!code) return "";
  const cc = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return "";
  return String.fromCodePoint(...[...cc].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

function parseVtSummaryLine(summary: string): {
  countryCode?: string;
  continent?: string;
  asn?: number;
  asOwner?: string;
  network?: string;
  registrar?: string;
} {
  const out: ReturnType<typeof parseVtSummaryLine> = {};
  const parts = summary.split(" · ").map((p) => p.trim());

  for (const part of parts) {
    const countryContinent = part.match(/^([A-Z]{2})(?:\s*\(([A-Z]{2})\))?$/);
    if (countryContinent && !out.countryCode) {
      out.countryCode = countryContinent[1];
      if (countryContinent[2]) out.continent = countryContinent[2];
      continue;
    }

    const asnMatch = part.match(/^AS(\d+)\s+(.+)$/i);
    if (asnMatch) {
      out.asn = Number(asnMatch[1]);
      out.asOwner = asnMatch[2].trim();
      continue;
    }

    if (/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(part) && !out.network) {
      out.network = part;
      continue;
    }

    const registrarMatch = part.match(/^registrar\s+(.+)$/i);
    if (registrarMatch) {
      out.registrar = registrarMatch[1].trim();
    }
  }

  return out;
}

function pushTrait(traits: IndicatorTrait[], seen: Set<string>, trait: IndicatorTrait) {
  const key = `${trait.id}:${trait.value.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  traits.push(trait);
}

export function buildIndicatorTraits(input: {
  indicatorType: IndicatorType;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}): IndicatorTrait[] {
  const { indicatorType, virustotalContext, abuseipdbContext } = input;
  const traits: IndicatorTrait[] = [];
  const seen = new Set<string>();

  const vtMeta = virustotalContext?.metadata;
  const parsed = virustotalContext?.metadataSummary
    ? parseVtSummaryLine(virustotalContext.metadataSummary)
    : {};

  const countryCode =
    abuseipdbContext?.countryCode ?? vtMeta?.country ?? parsed.countryCode;
  const countryName = abuseipdbContext?.countryName;
  const continent = vtMeta?.continent ?? parsed.continent;

  const countryLabel = formatCountryLabel(countryCode, countryName);
  if (countryLabel) {
    pushTrait(traits, seen, {
      id: "country",
      label: "Country",
      value: countryLabel,
      countryCode: countryCode?.trim().toUpperCase(),
    });
  }

  if (continent && continent !== countryCode) {
    pushTrait(traits, seen, {
      id: "continent",
      label: "Region",
      value: continent,
    });
  }

  const asn = vtMeta?.asn ?? parsed.asn;
  const asOwner = vtMeta?.asOwner ?? abuseipdbContext?.isp ?? parsed.asOwner;
  if (asn != null || asOwner) {
    const value =
      asn != null && asOwner
        ? `AS${asn} · ${asOwner}`
        : asn != null
          ? `AS${asn}`
          : asOwner!;
    pushTrait(traits, seen, { id: "asn", label: "ASN", value });
  }

  const network = vtMeta?.network ?? parsed.network;
  if (network && (indicatorType === "ip" || indicatorType === "domain")) {
    pushTrait(traits, seen, { id: "network", label: "Network", value: network });
  }

  const registrar = vtMeta?.registrar ?? parsed.registrar;
  if (registrar && indicatorType === "domain") {
    pushTrait(traits, seen, { id: "registrar", label: "Registrar", value: registrar });
  }

  if (abuseipdbContext?.usageType) {
    pushTrait(traits, seen, {
      id: "usage",
      label: "Usage",
      value: abuseipdbContext.usageType,
    });
  }

  const ptr = abuseipdbContext?.domain;
  if (ptr && indicatorType === "ip") {
    pushTrait(traits, seen, { id: "ptr", label: "PTR", value: ptr });
  }

  if (abuseipdbContext?.isTor) {
    pushTrait(traits, seen, { id: "tor", label: "Tor", value: "Exit node" });
  }

  return traits;
}

export function indicatorCountryFromEvidence(
  indicator: Pick<Indicator, "id" | "type" | "value">,
  evidence: Evidence[]
): { label: string; countryCode?: string } | null {
  const scoped = evidence.filter((e) => e.subjectId === indicator.id);
  const abuseipdbContext =
    indicator.type === "ip" ? abuseipdbContextFromEvidence(indicator.id, scoped) : null;
  const virustotalContext = virustotalContextFromEvidence(
    indicator.id,
    indicator.value,
    scoped,
    []
  );
  const countryTrait = buildIndicatorTraits({
    indicatorType: indicator.type,
    virustotalContext,
    abuseipdbContext,
  }).find((trait) => trait.id === "country");
  if (!countryTrait) return null;
  return { label: countryTrait.value, countryCode: countryTrait.countryCode };
}
