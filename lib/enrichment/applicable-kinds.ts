import { isPlatformEnrichmentKind } from "../integration-catalog";
import type { IndicatorType, IntegrationKind } from "../types";

/** Threat-intel adapters that support single-indicator lookup via pull config. */
const ENRICHMENT_BY_TYPE: Partial<Record<IndicatorType, IntegrationKind[]>> = {
  ip: ["greynoise", "abuseipdb", "virustotal", "mandiant", "recorded_future"],
  domain: ["virustotal", "mandiant", "recorded_future"],
  url: ["virustotal", "mandiant", "recorded_future", "abuse_ch"],
  hash_sha256: ["virustotal", "mandiant", "recorded_future"],
  hash_md5: ["virustotal", "mandiant"],
  email: [],
};

export function applicableEnrichmentKinds(type: IndicatorType): IntegrationKind[] {
  return (ENRICHMENT_BY_TYPE[type] ?? []).filter(isPlatformEnrichmentKind);
}
