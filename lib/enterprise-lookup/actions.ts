"use server";

/**
 * Enterprise Workbench Lookup — personal research sessions only.
 * Writes LookupSession rows; never creates or updates inventory Indicators.
 */

import { getServerSession } from "next-auth";
import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { authOptions } from "@/lib/auth/options";
import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import {
  assertManualRefreshAllowed,
} from "@/lib/enrichment/refresh-cooldown";
import { resolveServerCredentialsForKind } from "@/lib/server/tenant-credentials";
import { withTenantContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { inferMitreTechniquesFromEnrichment } from "@/lib/ide/mitre-infer";
import { lookupEnrichmentNeedsRecovery, withOtxAssociatedFilesProbeMarked } from "@/lib/ide/lookup-enrichment";
import {
  createLookupSession,
  findLookupSessionByValue,
  getLookupSession,
  listLookupHistory,
  updateLookupSession,
  type LookupHistoryEntry,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
} from "@/lib/ide/lookup-repository";
import { parseLookupInput, shouldRunLookupEnrichment } from "@/lib/ide/lookup-quota";
import {
  assertUsageAllowed,
  getIdeTenantContext,
  recordUsageEvent,
} from "@/lib/ide/usage";
import type { IndicatorType } from "@/lib/types";
import { assertEnterpriseProductKind } from "./auth";
import { withEnterpriseLookupView } from "./session-view";
import { scheduleLookupLedgerSnapshot } from "@/lib/outcome-ledger/lookup-snapshot";

async function requireEnterpriseSession() {
  const full = await getSessionAuth();
  if (full) {
    const ctx = await getIdeTenantContext(full.userId);
    if (!ctx) throw new Error("Sign in required");
    assertEnterpriseProductKind(ctx.productKind);
    return { session: full, ctx };
  }

  const raw = await getServerSession(authOptions);
  if (!raw?.userId) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(raw.userId);
  if (!ctx) throw new Error("Sign in required");
  assertEnterpriseProductKind(ctx.productKind);
  return {
    session: {
      userId: raw.userId,
      tenantId: raw.tenantId ?? ctx.tenantId,
      role: raw.role ?? ("user" as const),
    },
    ctx,
  };
}

async function runEnrichment(
  tenantId: string,
  type: IndicatorType,
  value: string,
  options?: { bypassCache?: boolean }
) {
  await withTenantContext(tenantId, async () => {
    await ensureTenant(tenantMetaForId(tenantId));
  });
  const kinds = applicableEnrichmentKinds(type);
  const credentialEntries = await Promise.all(
    kinds.map(
      async (kind) =>
        [kind, await resolveServerCredentialsForKind(tenantId, kind, [])] as const
    )
  );
  const credentialMap = new Map<string, Record<string, string>>(credentialEntries);
  return enrichIndicator({
    tenantId,
    indicatorType: type,
    indicatorValue: value,
    bypassCache: options?.bypassCache,
    resolveCredentials: (kind) => credentialMap.get(kind) ?? {},
    toolPlanMode: "standard",
  });
}

export async function enterpriseLookupAction(input: {
  value: string;
  indicatorType?: IndicatorType;
  sessionId?: string;
  refresh?: boolean;
}): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireEnterpriseSession();
  const { tenantId } = ctx;
  const { type, value } = parseLookupInput(input.value, input.indicatorType);

  let existing: LookupSessionRecord | null = null;
  if (input.sessionId) {
    existing = await getLookupSession(tenantId, session.userId, input.sessionId);
    if (!existing) throw new Error("Lookup session not found");
  } else {
    existing = await findLookupSessionByValue(tenantId, session.userId, value);
  }

  const needsRecovery = existing
    ? await lookupEnrichmentNeedsRecovery(existing.enrichment, type, tenantId)
    : false;
  const shouldEnrich = shouldRunLookupEnrichment({
    hasExistingSession: Boolean(existing),
    refresh: Boolean(input.refresh),
    needsRecovery,
  });
  if (!shouldEnrich && existing) {
    const record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId: session.userId,
    });
    return withEnterpriseLookupView(record);
  }

  const isManualRefresh = Boolean(existing && input.refresh);
  const isCredentialRecovery = Boolean(existing && needsRecovery && !input.refresh);
  if (isManualRefresh) {
    assertManualRefreshAllowed(existing!.lastManualEnrichmentAt);
    await assertUsageAllowed(session.userId, "manual_refresh");
  } else if (!isCredentialRecovery) {
    await assertUsageAllowed(session.userId, "lookup");
  }

  const enrichmentRaw = await runEnrichment(tenantId, type, value, {
    bypassCache: Boolean(input.refresh) || needsRecovery,
  });
  const enrichment = needsRecovery
    ? withOtxAssociatedFilesProbeMarked(enrichmentRaw)
    : enrichmentRaw;
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const manualRefreshAt = isManualRefresh ? new Date() : undefined;

  let record: LookupSessionRecord;
  if (existing) {
    record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId: session.userId,
      enrichment,
      brief: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
      lastManualEnrichmentAt: manualRefreshAt,
    });
  } else {
    record = await createLookupSession({
      tenantId,
      userId: session.userId,
      indicatorType: type,
      value: input.value.trim(),
      normalizedValue: value,
      enrichment,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
  }

  if (isManualRefresh) {
    await recordUsageEvent({
      tenantId,
      userId: session.userId,
      kind: "manual_refresh",
      metadata: { sessionId: record.id, value, surface: "enterprise_research" },
    });
  } else if (!isCredentialRecovery) {
    await recordUsageEvent({
      tenantId,
      userId: session.userId,
      kind: "lookup",
      metadata: { sessionId: record.id, value, surface: "enterprise_research" },
    });
  }

  const view = withEnterpriseLookupView(record);
  scheduleLookupLedgerSnapshot(tenantId, view);
  return view;
}

export async function enterpriseLookupRefreshAction(
  sessionId: string
): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireEnterpriseSession();
  const existing = await getLookupSession(ctx.tenantId, session.userId, sessionId);
  if (!existing) throw new Error("Lookup session not found");

  assertManualRefreshAllowed(existing.lastManualEnrichmentAt);
  await assertUsageAllowed(session.userId, "manual_refresh");

  const enrichment = await runEnrichment(
    ctx.tenantId,
    existing.indicatorType,
    existing.normalizedValue,
    { bypassCache: true }
  );
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const record = await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
    enrichment,
    brief: null,
    mitreTechniqueIds: techniqueIds,
    inferredActivityClass: activityClass,
    lastManualEnrichmentAt: new Date(),
  });
  await recordUsageEvent({
    tenantId: ctx.tenantId,
    userId: session.userId,
    kind: "manual_refresh",
    metadata: { sessionId: record.id, surface: "enterprise_research" },
  });
  const view = withEnterpriseLookupView(record);
  scheduleLookupLedgerSnapshot(ctx.tenantId, view);
  return view;
}

export async function enterpriseLookupGetAction(
  sessionId: string
): Promise<LookupSessionWithVerdict | null> {
  const { session, ctx } = await requireEnterpriseSession();
  const record = await getLookupSession(ctx.tenantId, session.userId, sessionId);
  if (!record) return null;
  // Touch lastViewedAt without blocking the response on a second round-trip.
  void updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId: record.id,
    userId: session.userId,
  }).catch(() => {
    /* best-effort history ordering */
  });
  return withEnterpriseLookupView(record);
}

export async function enterpriseLookupHistoryAction(
  limit?: number
): Promise<LookupHistoryEntry[]> {
  const { session, ctx } = await requireEnterpriseSession();
  return listLookupHistory({
    tenantId: ctx.tenantId,
    userId: session.userId,
    limit: limit ?? 50,
  });
}
