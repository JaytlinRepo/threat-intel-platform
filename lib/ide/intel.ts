// Derive the same header attributes (traits) and intel profile the enterprise
// indicator page shows, from an IDE lookup's vendor enrichment only.

import { buildIdeOpenContext } from "./open-context";
import {
  buildIndicatorIntelProfile,
  type IndicatorIntelProfile,
} from "@/lib/indicator-intel-profile";
import { buildIndicatorTraits, type IndicatorTrait } from "@/lib/indicator-traits";
import { enrichmentTagsFromResult } from "@/lib/enrichment/format";
import { curateLookupTags } from "./lookup-tags";
import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import { abuseipdbContextFromEnrichment } from "@/lib/enrichment/abuseipdb-display";
import { detonationContextFromEnrichment } from "@/lib/enrichment/detonation-display";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { LookupSessionRecord } from "./lookup-repository";

/** Domain age from the RDAP whois_record claim — the highest-signal, always-shown
 *  registration tell (alarming when young, reassuring when old). */
export function domainAgeTrait(enrichment: EnrichmentResult): IndicatorTrait | null {
  const claim = enrichment.claims.find(
    (c) => c.claimType === "whois_record" && c.externalId.startsWith("rdap:")
  );
  if (!claim) return null;
  const ageMatch = claim.claimSummary.match(/(\d+)\s+days?\s+old/);
  if (!ageMatch) return null;
  const days = Number(ageMatch[1]);
  const tag = claim.hints?.tags?.[0];
  const emphasis =
    tag === "newly-registered"
      ? " · newly registered"
      : tag === "recently-registered"
        ? " · recently registered"
        : "";
  return {
    id: "domain-age",
    label: "Domain age",
    value: `${days} day${days === 1 ? "" : "s"}${emphasis}`,
  };
}

export interface LookupIntelBundle {
  traits: IndicatorTrait[];
  tags: string[];
  intelProfile: IndicatorIntelProfile | null;
}

export function buildLookupIntel(session: LookupSessionRecord): LookupIntelBundle {
  if (!session.enrichment) return { traits: [], tags: [], intelProfile: null };

  const isHash =
    session.indicatorType === "hash_sha256" || session.indicatorType === "hash_md5";

  const virustotalContext = virustotalContextFromEnrichment(session.enrichment, []);
  const abuseipdbContext =
    session.indicatorType === "ip" ? abuseipdbContextFromEnrichment(session.enrichment) : null;
  const detonationContext = isHash
    ? detonationContextFromEnrichment(session.enrichment)
    : null;

  const traits = buildIndicatorTraits({
    indicatorType: session.indicatorType,
    virustotalContext,
    abuseipdbContext,
    detonationContext,
  });

  // Surface domain age (RDAP) as an always-visible header trait.
  if (session.indicatorType === "domain") {
    const ageTrait = domainAgeTrait(session.enrichment);
    if (ageTrait) traits.push(ageTrait);
  }

  const openContext = buildIdeOpenContext({
    indicatorType: session.indicatorType,
    indicatorValue: session.normalizedValue,
    enrichment: session.enrichment,
    activityClass: session.inferredActivityClass ?? "unknown",
  });

  const intelProfile = buildIndicatorIntelProfile({
    openContext,
    indicatorType: session.indicatorType,
    indicatorValue: session.normalizedValue,
    enrichment: session.enrichment,
    virustotalContext,
    abuseipdbContext,
    detonationContext,
  });

  return {
    traits,
    tags: curateLookupTags(enrichmentTagsFromResult(session.enrichment)),
    intelProfile,
  };
}
