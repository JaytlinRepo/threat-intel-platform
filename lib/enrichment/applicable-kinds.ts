import { isPlatformEnrichmentKind, type IntegrationKind } from "../integration-catalog";
import type { IndicatorType } from "../types";

/** Threat-intel adapters that support single-indicator lookup via pull config. */
const ENRICHMENT_BY_TYPE: Partial<Record<IndicatorType, IntegrationKind[]>> = {
  ip: [
    "greynoise",
    "abuseipdb",
    "virustotal",
    "shodan",
    "alienvault_otx",
    "abuse_ch",
    "mandiant",
    "recorded_future",
  ],
  domain: ["virustotal", "alienvault_otx", "abuse_ch", "mandiant", "recorded_future"],
  url: ["virustotal", "abuse_ch", "mandiant", "recorded_future"],
  hash_sha256: ["virustotal", "alienvault_otx", "abuse_ch", "mandiant", "recorded_future"],
  hash_md5: ["virustotal", "alienvault_otx", "abuse_ch", "mandiant"],
  email: [],
};

export function applicableEnrichmentKinds(type: IndicatorType): IntegrationKind[] {
  return (ENRICHMENT_BY_TYPE[type] ?? []).filter(isPlatformEnrichmentKind);
}
