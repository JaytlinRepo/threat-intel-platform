import { isPlatformEnrichmentKind } from "../integration-catalog";
import type { IndicatorType, IntegrationKind } from "../types";

/** Threat-intel adapters that support single-indicator lookup via pull config. */
const ENRICHMENT_BY_TYPE: Partial<Record<IndicatorType, IntegrationKind[]>> = {
  ip: [
    "greynoise",
    "abuseipdb",
    "virustotal",
    "shodan",
    "alienvault_otx",
    "abuse_ch",
    "tor_exit",
    "mandiant",
    "recorded_future",
    "misp",
  ],
  domain: [
    "virustotal",
    "alienvault_otx",
    "abuse_ch",
    "mandiant",
    "recorded_future",
    "misp",
    "rdap",
    "crt_sh",
    "openphish",
    "google_safe_browsing",
  ],
  url: [
    "virustotal",
    "alienvault_otx",
    "abuse_ch",
    "mandiant",
    "recorded_future",
    "misp",
    "openphish",
    "google_safe_browsing",
  ],
  hash_sha256: [
    "virustotal",
    "alienvault_otx",
    "abuse_ch",
    "mandiant",
    "recorded_future",
    "misp",
    "circl_hashlookup",
    "hatching_triage",
  ],
  hash_md5: [
    "virustotal",
    "alienvault_otx",
    "abuse_ch",
    "mandiant",
    "recorded_future",
    "misp",
    "circl_hashlookup",
    "hatching_triage",
  ],
  // Email deferred in Lookup until we have non-MISP coverage for self-serve tenants.
  email: [],
};

export function applicableEnrichmentKinds(type: IndicatorType): IntegrationKind[] {
  return (ENRICHMENT_BY_TYPE[type] ?? []).filter(isPlatformEnrichmentKind);
}
