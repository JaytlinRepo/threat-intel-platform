// Shared Analyst IDE brief cache — cross-tenant, keyed by indicator value.
// Accessed via the raw client (no tenant RLS), like VendorEnrichmentCache.

import { prisma } from "@/lib/db/client";
import { indicatorBriefTtlMs } from "@/lib/indicator-brief-cache";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { IndicatorType } from "@/lib/types";

export interface IdeBriefCachePayload {
  brief: GenerateIndicatorBriefResponse["brief"];
  suggestedSteps: GenerateIndicatorBriefResponse["suggestedSteps"];
  source: GenerateIndicatorBriefResponse["source"];
  stepsSource: GenerateIndicatorBriefResponse["stepsSource"];
  /** Enrichment-snapshot fingerprint (see lib/ide/brief-snapshot.ts). Absent on
   *  pre-invariant rows — the caller treats a missing fingerprint as a mismatch. */
  enrichmentFingerprint?: string;
}

export function briefResponseFromIdeCache(
  payload: IdeBriefCachePayload
): GenerateIndicatorBriefResponse {
  return {
    brief: payload.brief,
    suggestedSteps: payload.suggestedSteps,
    source: payload.source,
    stepsSource: payload.stepsSource,
    thinkingTrace: "",
    configured: payload.source === "azure" || payload.stepsSource === "azure",
    enrichmentFingerprint: payload.enrichmentFingerprint,
  };
}

export async function getIdeBriefCache(
  indicatorType: IndicatorType,
  indicatorValue: string
): Promise<GenerateIndicatorBriefResponse | null> {
  const normalized = normalizeIndicatorValue(indicatorType, indicatorValue);
  const row = await prisma.ideBriefCache.findUnique({
    where: {
      indicatorType_indicatorValue: { indicatorType, indicatorValue: normalized },
    },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await prisma.ideBriefCache
      .delete({
        where: {
          indicatorType_indicatorValue: { indicatorType, indicatorValue: normalized },
        },
      })
      .catch(() => undefined);
    return null;
  }
  const payload = row.payload as unknown as IdeBriefCachePayload;
  if (!payload?.brief) return null;
  return briefResponseFromIdeCache(payload);
}

export async function upsertIdeBriefCache(input: {
  indicatorType: IndicatorType;
  indicatorValue: string;
  result: GenerateIndicatorBriefResponse;
  lastFetchedByTenantId?: string;
}): Promise<void> {
  const normalized = normalizeIndicatorValue(input.indicatorType, input.indicatorValue);
  const payload: IdeBriefCachePayload = {
    brief: input.result.brief,
    suggestedSteps: input.result.suggestedSteps,
    source: input.result.source,
    stepsSource: input.result.stepsSource,
    enrichmentFingerprint: input.result.enrichmentFingerprint,
  };
  const expiresAt = new Date(Date.now() + indicatorBriefTtlMs(input.indicatorType));
  await prisma.ideBriefCache.upsert({
    where: {
      indicatorType_indicatorValue: { indicatorType: input.indicatorType, indicatorValue: normalized },
    },
    create: {
      indicatorType: input.indicatorType,
      indicatorValue: normalized,
      payload: payload as object,
      expiresAt,
      lastFetchedByTenantId: input.lastFetchedByTenantId ?? null,
    },
    update: {
      payload: payload as object,
      expiresAt,
      fetchedAt: new Date(),
      lastFetchedByTenantId: input.lastFetchedByTenantId ?? null,
    },
  });
}
