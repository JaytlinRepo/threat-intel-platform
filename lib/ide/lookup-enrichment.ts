// When a cached IDE lookup was stored without vendor keys, re-enrich once keys exist.
// Also recovers sessions enriched before OTX associated-files shipped, and sessions
// where OTX timed out / errored so /malware associations never landed.

import { applicableEnrichmentKinds } from "@/lib/enrichment/orchestrator";
import {
  enrichmentMissingOtxAssociatedFilesProbe,
  withOtxAssociatedFilesProbeMarked,
} from "@/lib/enrichment/associated-file-context";
import { isServerConfiguredForKind } from "@/lib/server/tenant-credentials";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType, IntegrationKind } from "@/lib/types";

export { withOtxAssociatedFilesProbeMarked };

const CREDENTIAL_SKIP_MESSAGE = /not available for this indicator right now/i;

/** Vendors that materially change the brief when their keys were missing on first lookup. */
const RECOVERY_KINDS: IntegrationKind[] = [
  "virustotal",
  "abuseipdb",
  "greynoise",
  "alienvault_otx",
  "abuse_ch",
];

export function enrichmentCredentialSkippedKinds(
  enrichment: EnrichmentResult | null,
  indicatorType: IndicatorType
): IntegrationKind[] {
  if (!enrichment) {
    return applicableEnrichmentKinds(indicatorType).filter((kind) =>
      RECOVERY_KINDS.includes(kind)
    );
  }

  return RECOVERY_KINDS.filter((kind) => {
    const source = enrichment.sources.find((row) => row.kind === kind);
    return (
      source?.status === "skipped" && CREDENTIAL_SKIP_MESSAGE.test(source.message ?? "")
    );
  });
}

/** True when stored enrichment is missing or skipped vendors that are configured now. */
export async function lookupEnrichmentNeedsRecovery(
  enrichment: EnrichmentResult | null,
  indicatorType: IndicatorType,
  tenantId: string
): Promise<boolean> {
  if (!enrichment) return true;

  // Sessions enriched before OTX associated-file context — reopen re-pulls once.
  if (enrichmentMissingOtxAssociatedFilesProbe(enrichment, indicatorType)) {
    if (await isServerConfiguredForKind(tenantId, "alienvault_otx")) return true;
  }

  const skippedKinds = enrichmentCredentialSkippedKinds(enrichment, indicatorType);
  if (skippedKinds.length === 0) return false;

  for (const kind of skippedKinds) {
    if (await isServerConfiguredForKind(tenantId, kind)) return true;
  }
  return false;
}
