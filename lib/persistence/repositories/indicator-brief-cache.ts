import { getDb } from "@/lib/db/transaction-context";
import { indicatorBriefTtlMs } from "@/lib/indicator-brief-cache";
import type { IndicatorBriefCacheEntry } from "@/lib/indicator-brief-cache";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { IndicatorType } from "@/lib/types";

export async function getPersistedIndicatorBrief(
  tenantId: string,
  indicatorId: string
): Promise<IndicatorBriefCacheEntry | null> {
  const row = await getDb().indicatorBriefCache.findUnique({
    where: { tenantId_indicatorId: { tenantId, indicatorId } },
  });
  if (!row) return null;
  if (row.expiresAt.getTime() <= Date.now()) {
    await getDb().indicatorBriefCache.delete({
      where: { tenantId_indicatorId: { tenantId, indicatorId } },
    });
    return null;
  }
  const payload = row.payload as unknown as IndicatorBriefCacheEntry;
  if (!payload?.brief) return null;
  return payload;
}

export async function savePersistedIndicatorBrief(
  tenantId: string,
  indicatorId: string,
  indicatorType: IndicatorType,
  result: GenerateIndicatorBriefResponse
): Promise<void> {
  const cachedAt = new Date().toISOString();
  const payload: IndicatorBriefCacheEntry = {
    brief: result.brief,
    suggestedSteps: result.suggestedSteps,
    source: result.source,
    stepsSource: result.stepsSource,
    cachedAt,
  };
  const expiresAt = new Date(Date.now() + indicatorBriefTtlMs(indicatorType));
  await getDb().indicatorBriefCache.upsert({
    where: { tenantId_indicatorId: { tenantId, indicatorId } },
    create: {
      tenantId,
      indicatorId,
      payload: payload as object,
      expiresAt,
    },
    update: {
      payload: payload as object,
      expiresAt,
    },
  });
}

export function briefResponseFromCacheEntry(
  entry: IndicatorBriefCacheEntry
): GenerateIndicatorBriefResponse {
  return {
    brief: entry.brief,
    suggestedSteps: entry.suggestedSteps,
    source: entry.source,
    stepsSource: entry.stepsSource,
    thinkingTrace: "",
    configured: entry.source === "azure" || entry.stepsSource === "azure",
  };
}
