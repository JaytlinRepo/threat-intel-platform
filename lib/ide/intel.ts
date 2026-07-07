// Derive the same header attributes (traits) and intel profile the enterprise
// indicator page shows, from an IDE lookup's vendor enrichment only.

import { buildIdeOpenContext } from "./open-context";
import {
  buildIndicatorIntelProfile,
  type IndicatorIntelProfile,
} from "@/lib/indicator-intel-profile";
import { buildIndicatorTraits, type IndicatorTrait } from "@/lib/indicator-traits";
import { enrichmentTagsFromResult } from "@/lib/enrichment/format";
import { virustotalContextFromEnrichment } from "@/lib/enrichment/virustotal-display";
import { abuseipdbContextFromEnrichment } from "@/lib/enrichment/abuseipdb-display";
import type { LookupSessionRecord } from "./lookup-repository";

export interface LookupIntelBundle {
  traits: IndicatorTrait[];
  tags: string[];
  intelProfile: IndicatorIntelProfile | null;
}

export function buildLookupIntel(session: LookupSessionRecord): LookupIntelBundle {
  if (!session.enrichment) return { traits: [], tags: [], intelProfile: null };

  const virustotalContext = virustotalContextFromEnrichment(session.enrichment, []);
  const abuseipdbContext =
    session.indicatorType === "ip" ? abuseipdbContextFromEnrichment(session.enrichment) : null;

  const traits = buildIndicatorTraits({
    indicatorType: session.indicatorType,
    virustotalContext,
    abuseipdbContext,
  });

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
  });

  return {
    traits,
    tags: enrichmentTagsFromResult(session.enrichment),
    intelProfile,
  };
}
