/**
 * Lookup operations keyed by actor (userId + tenantId).
 * Used by session server actions and the Lookup MCP / HTTP API.
 */

import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import {
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { planVendorEnrichmentTools } from "@/lib/enrichment/vendor-tools";
import { withTenantContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import type { IndicatorType, Sensitivity } from "@/lib/types";
import { buildIdeOpenContext } from "./open-context";
import { inferMitreTechniquesFromEnrichment } from "./mitre-infer";
import {
  assertManualRefreshAllowed,
} from "@/lib/enrichment/refresh-cooldown";
import {
  createLookupSession,
  findLookupSessionByValue,
  getLookupSession,
  listLookupHistory,
  searchLookupHistoryByPrefix,
  updateLookupSession,
  type LookupHistoryEntry,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
} from "./lookup-repository";
import { buildLookupVerdict } from "./verdict";
import { buildLookupIntel } from "./intel";
import { briefMatchesEnrichment } from "./brief-snapshot";
import { resolveLookupSessionMitre } from "./lookup-mitre";
import { formatVerdictGlanceWhyFromEvidence } from "@/lib/verdict-glance";
import { scheduleLookupLedgerSnapshot } from "@/lib/outcome-ledger/lookup-snapshot";
import {
  assertUsageAllowed,
  recordUsageEvent,
} from "./usage";
import { normalizeIdePlan, planHistoryLimit, type IdePlan } from "./plans";
import { buildIdeLookupReport } from "./report";
import { parseLookupInput, shouldRunLookupEnrichment } from "./lookup-quota";
import { EPHEMERAL_LOOKUP_SESSION_PREFIX } from "./bulk-lookup";
import { lookupEnrichmentNeedsRecovery, withOtxAssociatedFilesProbeMarked } from "./lookup-enrichment";
import {
  canSuggestLookupPrefix,
  mergeLookupSuggestions,
  LOOKUP_SUGGEST_LIMIT,
  type LookupSuggestion,
} from "./lookup-suggest";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";

export interface LookupActor {
  userId: string;
  tenantId: string;
  /** When known (session / MCP), used for history retention and plan gates. */
  plan?: IdePlan;
}

export async function runLookupEnrichment(
  tenantId: string,
  type: IndicatorType,
  value: string,
  options?: { bypassCache?: boolean }
) {
  await withTenantContext(tenantId, async () => {
    await ensureTenant(tenantMetaForId(tenantId));
  });
  // Resolve credentials only for the tools the standard plan will actually
  // invoke — comprehensive-only vendors (Shodan, Mandiant, Recorded Future,
  // MISP) are skipped by enrichIndicator's standard mode anyway, so resolving
  // their credentials here was a wasted Key Vault / DB round trip per lookup.
  const toolPlan = planVendorEnrichmentTools({ indicatorType: type, mode: "standard" });
  const credentialEntries = await Promise.all(
    toolPlan.selectedKinds.map(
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

export function withLookupDerivedView(
  record: LookupSessionRecord
): LookupSessionWithVerdict {
  const mitre = resolveLookupSessionMitre(record);
  // Single-source-of-truth: the verdict is always scored fresh from
  // `record.enrichment`, so the brief rendered beside it must have been
  // synthesized from that SAME snapshot. A persisted brief whose fingerprint
  // doesn't match (e.g. written from a richer snapshot before a vendor was
  // throttled) is dropped here so the UI regenerates it via ensureLookupBrief
  // against the current facts — never a "block recommended" narrative next to a
  // 0/low verdict. See lib/ide/brief-snapshot.ts.
  const brief =
    record.brief &&
    record.enrichment &&
    briefMatchesEnrichment(record.brief.enrichmentFingerprint, record.enrichment)
      ? record.brief
      : null;
  const normalized: LookupSessionRecord = {
    ...record,
    brief,
    mitreTechniqueIds: mitre.mitreTechniqueIds,
    inferredActivityClass: mitre.inferredActivityClass,
  };
  const bundle = buildLookupVerdict(normalized);
  const intel = buildLookupIntel(normalized);
  const glanceWhy = bundle
    ? formatVerdictGlanceWhyFromEvidence(
        bundle.verdict,
        Object.fromEntries(bundle.sources.map((source) => [source.id, source])),
        bundle.evidence
      )
    : null;

  const intelProfile = intel.intelProfile
    ? {
        ...intel.intelProfile,
        assessment: {
          ...intel.intelProfile.assessment,
          glanceWhy: glanceWhy?.line ?? null,
          // Prefer the factor-math line over the first raw vendor bullet.
          summary: glanceWhy?.line ?? intel.intelProfile.assessment.summary,
        },
      }
    : null;

  return {
    ...normalized,
    verdict: bundle?.verdict ?? null,
    verdictEvidence: bundle?.evidence ?? [],
    verdictSources: bundle?.sources ?? [],
    verdictChip: bundle?.chip ?? null,
    traits: intel.traits,
    tags: intel.tags,
    intelProfile,
    glanceWhy,
  };
}

function makeEphemeralLookupSession(input: {
  indicatorType: IndicatorType;
  value: string;
  normalizedValue: string;
  enrichment: LookupSessionRecord["enrichment"];
  mitreTechniqueIds: string[];
  inferredActivityClass: LookupSessionRecord["inferredActivityClass"];
}): LookupSessionRecord {
  const now = new Date().toISOString();
  return {
    id: `${EPHEMERAL_LOOKUP_SESSION_PREFIX}${crypto.randomUUID()}`,
    indicatorType: input.indicatorType,
    value: input.value,
    normalizedValue: input.normalizedValue,
    enrichment: input.enrichment,
    brief: null,
    mitreTechniqueIds: input.mitreTechniqueIds,
    inferredActivityClass: input.inferredActivityClass,
    notes: null,
    analystOutcome: null,
    lastManualEnrichmentAt: null,
    createdAt: now,
    lastViewedAt: now,
  };
}

export async function performLookup(
  actor: LookupActor,
  input: {
    value: string;
    indicatorType?: IndicatorType;
    sessionId?: string;
    refresh?: boolean;
    /** Quota already consumed by the caller (e.g. bulk prepaid). Skip assert+record. */
    prepaid?: boolean;
    /** Skip writing a Lookup session / history row (bulk list upload). */
    persist?: boolean;
  }
): Promise<LookupSessionWithVerdict> {
  const { tenantId, userId } = actor;
  const persist = input.persist !== false;
  const { type, value } = parseLookupInput(input.value, input.indicatorType);

  let existing: LookupSessionRecord | null = null;
  if (input.sessionId) {
    existing = await getLookupSession(tenantId, userId, input.sessionId);
    if (!existing) throw new Error("Lookup session not found");
  } else {
    existing = await findLookupSessionByValue(tenantId, userId, value);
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
    if (!persist) {
      return withLookupDerivedView(
        makeEphemeralLookupSession({
          indicatorType: existing.indicatorType,
          value: existing.value,
          normalizedValue: existing.normalizedValue,
          enrichment: existing.enrichment,
          mitreTechniqueIds: existing.mitreTechniqueIds,
          inferredActivityClass: existing.inferredActivityClass,
        })
      );
    }
    const record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId,
    });
    return withLookupDerivedView(record);
  }

  const isCredentialRecovery = Boolean(existing && needsRecovery && !input.refresh);
  const isManualRefresh = Boolean(existing && input.refresh);
  const prepaid = Boolean(input.prepaid);
  if (!prepaid) {
    if (isManualRefresh) {
      assertManualRefreshAllowed(existing!.lastManualEnrichmentAt);
      await assertUsageAllowed(userId, "manual_refresh");
    }
    if (!isCredentialRecovery && !isManualRefresh) {
      await assertUsageAllowed(userId, "lookup");
    }
  }

  const enrichmentRaw = await runLookupEnrichment(tenantId, type, value, {
    bypassCache: Boolean(input.refresh) || needsRecovery,
  });
  const enrichment = needsRecovery
    ? withOtxAssociatedFilesProbeMarked(enrichmentRaw)
    : enrichmentRaw;
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
  const manualRefreshAt = isManualRefresh ? new Date() : undefined;

  let record: LookupSessionRecord;
  if (!persist) {
    record = makeEphemeralLookupSession({
      indicatorType: type,
      value: input.value.trim(),
      normalizedValue: value,
      enrichment,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
  } else if (existing) {
    record = await updateLookupSession({
      tenantId,
      sessionId: existing.id,
      userId,
      enrichment,
      brief: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
      lastManualEnrichmentAt: manualRefreshAt,
    });
  } else {
    record = await createLookupSession({
      tenantId,
      userId,
      indicatorType: type,
      value: input.value.trim(),
      normalizedValue: value,
      enrichment,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
  }

  if (!prepaid) {
    if (isManualRefresh) {
      await recordUsageEvent({
        tenantId,
        userId,
        kind: "manual_refresh",
        metadata: { sessionId: record.id, value },
      });
    } else if (!isCredentialRecovery) {
      await recordUsageEvent({
        tenantId,
        userId,
        kind: "lookup",
        metadata: { sessionId: record.id, value, refresh: false },
      });
    }
  }

  const view = withLookupDerivedView(record);
  if (persist) {
    scheduleLookupLedgerSnapshot(tenantId, view);
  }
  return view;
}

export async function performGetLookupSession(
  actor: LookupActor,
  sessionId: string,
  options?: {
    ensureBrief?: (
      sessionId: string
    ) => Promise<GenerateIndicatorBriefResponse | null>;
  }
): Promise<LookupSessionWithVerdict | null> {
  const { tenantId, userId } = actor;
  const existing = await getLookupSession(tenantId, userId, sessionId);
  if (!existing) return null;

  const needsRecovery = await lookupEnrichmentNeedsRecovery(
    existing.enrichment,
    existing.indicatorType,
    tenantId
  );

  if (needsRecovery) {
    // Re-pull missing credential vendors and/or OTX associated-file context.
    // Bypass the vendor cache so stale reputation-only OTX rows are not reused
    // without a fresh `/malware` pass.
    const enrichmentRaw = await runLookupEnrichment(
      tenantId,
      existing.indicatorType,
      existing.normalizedValue,
      { bypassCache: true }
    );
    const enrichment = withOtxAssociatedFilesProbeMarked(enrichmentRaw);
    const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);
    const record = await updateLookupSession({
      tenantId,
      sessionId,
      userId,
      enrichment,
      brief: null,
      mitreTechniqueIds: techniqueIds,
      inferredActivityClass: activityClass,
    });
    // Recovery is a free read-path repair — do not deposit ledger rows here.
    // Deposits stay on performLookup / enterprise enrich writes only.
    return withLookupDerivedView(record);
  }

  const record = await updateLookupSession({
    tenantId,
    sessionId,
    userId,
  });
  void options;
  return withLookupDerivedView(record);
}

export async function performLookupHistory(
  actor: LookupActor,
  plan?: IdePlan
): Promise<LookupHistoryEntry[]> {
  const limit = planHistoryLimit(normalizeIdePlan(plan ?? actor.plan));
  return listLookupHistory({
    tenantId: actor.tenantId,
    userId: actor.userId,
    limit: Number.isFinite(limit) ? limit : 200,
  });
}

export async function performSuggestLookup(
  actor: LookupActor,
  prefixRaw: string
): Promise<LookupSuggestion[]> {
  const prefix = prefixRaw.trim();
  if (!canSuggestLookupPrefix(prefix)) return [];

  // Tenant/user history only — never the platform VendorEnrichmentCache
  // (membership + fetchedAt would disclose who looked what up; see decisions §35).
  const historyRows = await searchLookupHistoryByPrefix({
    tenantId: actor.tenantId,
    userId: actor.userId,
    prefix,
    limit: LOOKUP_SUGGEST_LIMIT,
  });

  return mergeLookupSuggestions({
    history: historyRows.map((row) => ({
      value: row.normalizedValue,
      indicatorType: row.indicatorType,
    })),
    limit: LOOKUP_SUGGEST_LIMIT,
  });
}

export async function performBuildLookupReport(
  actor: LookupActor,
  sessionId: string,
  reportSensitivity: Sensitivity | undefined,
  ensureBrief: (
    sessionId: string
  ) => Promise<GenerateIndicatorBriefResponse | null>
) {
  const record = await getLookupSession(actor.tenantId, actor.userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  const openContext = buildIdeOpenContext({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    enrichment: record.enrichment,
    activityClass: record.inferredActivityClass ?? "unknown",
  });

  let brief = record.brief;
  if (!brief) {
    brief = await ensureBrief(sessionId).catch((error: unknown) => {
      console.error("[lookup-ops] brief unavailable for report:", error);
      return null;
    });
  }

  const verdictBundle = buildLookupVerdict(record);
  const report = buildIdeLookupReport({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    activityClass: record.inferredActivityClass ?? "unknown",
    mitreTechniqueIds: record.mitreTechniqueIds,
    openContext,
    enrichment: record.enrichment,
    reportSensitivity,
    brief,
    verdictChip: verdictBundle?.chip ?? undefined,
  });
  return { record, report };
}

export async function performGenerateLookupReport(
  actor: LookupActor,
  sessionId: string,
  reportSensitivity: Sensitivity | undefined,
  ensureBrief: (
    sessionId: string
  ) => Promise<GenerateIndicatorBriefResponse | null>
) {
  await assertUsageAllowed(actor.userId, "report");
  const { report } = await performBuildLookupReport(
    actor,
    sessionId,
    reportSensitivity,
    ensureBrief
  );
  await recordUsageEvent({
    tenantId: actor.tenantId,
    userId: actor.userId,
    kind: "report",
    metadata: { sessionId },
  });
  return report;
}
