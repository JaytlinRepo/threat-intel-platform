"use server";

import { requirePlatformOperator, isAuthenticatedPlatformOperator } from "@/lib/auth/platform-operator-access";
import { enrichmentAutoRefreshDays } from "@/lib/enrichment/enrichment-staleness";
import {
  enrichmentHealthDisabled,
  getEnrichmentHealthSnapshot,
  type EnrichmentHealthSnapshot,
} from "@/lib/enrichment/enrichment-health";
import { isVendorEnrichmentCacheEnabled } from "@/lib/enrichment/cache";

export async function isPlatformOperatorAction(input: {
  userId: string;
}): Promise<boolean> {
  return isAuthenticatedPlatformOperator(input.userId);
}

export async function getEnrichmentHealthAction(input: {
  userId: string;
}): Promise<EnrichmentHealthSnapshot> {
  await requirePlatformOperator(input.userId);

  const refreshPolicyDays = enrichmentAutoRefreshDays();
  if (!isVendorEnrichmentCacheEnabled()) {
    return enrichmentHealthDisabled(refreshPolicyDays);
  }

  return getEnrichmentHealthSnapshot(refreshPolicyDays);
}
