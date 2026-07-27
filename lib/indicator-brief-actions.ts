"use server";

import { getSessionAuth, resolveTenantIdForRead } from "@/lib/auth/resolve-tenant";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { withTenantContext } from "@/lib/db/tenant-context";
import {
  runBriefGeneration,
  type GenerateIndicatorBriefResponse,
} from "@/lib/ai/brief-service";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";
import type { IndicatorType } from "./types";
import type { IndicatorBriefToolContext } from "./indicator-brief-types";
import type { IndicatorBriefCacheEntry } from "./indicator-brief-cache";
import { isPersistenceEnabled, bootstrapTenantId } from "./persistence/config";
import {
  briefResponseFromCacheEntry,
  getPersistedIndicatorBrief,
  savePersistedIndicatorBrief,
} from "@/lib/persistence/repositories/indicator-brief-cache";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import { shouldReuseCachedBrief } from "@/lib/indicator-brief-cache-policy";

export type { GenerateIndicatorBriefResponse } from "./indicator-brief-generate";

async function resolveBriefTenantId(): Promise<string> {
  const session = await getSessionAuth();
  if (session?.tenantId) return session.tenantId;
  try {
    return await resolveTenantIdForRead();
  } catch {
    return bootstrapTenantId();
  }
}

export async function generateIndicatorBriefAction(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[]
) {
  return runBriefGeneration(toolContext, deterministicSteps);
}

/** Cache-aware brief generation for indicator detail (demo + signed-in). */
export async function runIndicatorBriefGenerationAction(
  toolContext: IndicatorBriefToolContext,
  deterministicSteps: IndicatorSuggestedStep[]
): Promise<GenerateIndicatorBriefResponse> {
  const session = await getSessionAuth();
  if (entraAuthConfigured() && !session) {
    throw new Error("Unauthorized");
  }

  const tenantId = await resolveBriefTenantId();
  const indicatorId = toolContext.indicator.id;

  if (isPersistenceEnabled()) {
    try {
      const cached = await withTenantContext(tenantId, () =>
        getPersistedIndicatorBrief(tenantId, indicatorId)
      );
      if (
        cached &&
        shouldReuseCachedBrief(
          cached.source,
          cached.stepsSource,
          isAzureOpenAiConfigured()
        )
      ) {
        return briefResponseFromCacheEntry(cached);
      }
    } catch (error) {
      console.warn("Indicator brief cache read skipped:", error);
    }
  }

  const result = await runBriefGeneration(toolContext, deterministicSteps);

  if (isPersistenceEnabled()) {
    try {
      await withTenantContext(tenantId, () =>
        savePersistedIndicatorBrief(
          tenantId,
          indicatorId,
          toolContext.indicator.type as IndicatorType,
          result
        )
      );
    } catch (error) {
      console.warn("Indicator brief cache write skipped:", error);
    }
  }

  return result;
}

export async function getIndicatorBriefAzureStatusAction(): Promise<{ configured: boolean }> {
  return { configured: isAzureOpenAiConfigured() };
}

/** Tenant-scoped brief cache (Postgres) — shared across analysts for 7 days. */
export async function getPersistedIndicatorBriefAction(
  indicatorId: string
): Promise<IndicatorBriefCacheEntry | null> {
  if (!isPersistenceEnabled() || !indicatorId.trim()) return null;

  let tenantId: string;
  try {
    tenantId = await resolveTenantIdForRead();
  } catch {
    const session = await getSessionAuth();
    tenantId = session?.tenantId ?? bootstrapTenantId();
  }

  try {
    const cached = await withTenantContext(tenantId, () =>
      getPersistedIndicatorBrief(tenantId, indicatorId)
    );
    if (
      cached &&
      shouldReuseCachedBrief(
        cached.source,
        cached.stepsSource,
        isAzureOpenAiConfigured()
      )
    ) {
      return cached;
    }
    return null;
  } catch (error) {
    console.warn("Indicator brief cache read skipped:", error);
    return null;
  }
}
