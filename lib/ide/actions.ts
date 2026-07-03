"use server";

import { getSessionAuth } from "@/lib/auth/resolve-tenant";
import { verifyEmailToken } from "@/lib/auth/email-verification";
import { inferIndicatorType } from "@/lib/bulk-submit";
import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import { withTenantContext } from "@/lib/db/tenant-context";
import { tenantMetaForId } from "@/lib/persistence/config";
import { ensureTenant } from "@/lib/persistence/repositories/tenant";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import { matchesType } from "@/lib/validation";
import { buildDeterministicAgentBrief } from "@/lib/indicator-brief-deterministic";
import { generateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { isAzureOpenAiConfigured } from "@/lib/server/azure-openai";
import {
  getIdeBriefCache,
  upsertIdeBriefCache,
} from "@/lib/persistence/repositories/ide-brief-cache";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType } from "@/lib/types";
import { signUpIdeAccount, type IdeSignupInput } from "./signup";
import { buildIdeOpenContext } from "./open-context";
import { inferMitreTechniquesFromEnrichment } from "./mitre-infer";
import {
  createLookupSession,
  deleteLookupSession,
  findLookupSessionByValue,
  getLookupSession,
  listLookupHistory,
  updateLookupSession,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
} from "./lookup-repository";
import { buildLookupVerdict } from "./verdict";
import { buildLookupIntel } from "./intel";
import {
  assertUsageAllowed,
  getIdeTenantContext,
  getUsageSummaryForUser,
  recordUsageEvent,
} from "./usage";
import { buildIdeBriefToolContext } from "./brief-context";
import { buildIdeLookupReport } from "./report";
import { fetchReadablePage, type BrowseResult } from "./browse";
import { IDE_PLAN_LIMITS } from "./plans";

async function requireIdeSession() {
  const session = await getSessionAuth();
  if (!session) throw new Error("Sign in required");
  const ctx = await getIdeTenantContext(session.userId);
  if (!ctx || ctx.productKind !== "analyst_ide") {
    throw new Error("Analyst IDE account required");
  }
  return { session, ctx };
}

function parseLookupValue(raw: string, explicitType?: IndicatorType): {
  type: IndicatorType;
  value: string;
} {
  const trimmed = raw.trim();
  const inferred = explicitType ?? inferIndicatorType(trimmed);
  if (!inferred) throw new Error("Could not determine indicator type — use IP, domain, URL, hash, or email");
  const value = normalizeIndicatorValue(inferred, trimmed);
  if (!matchesType(inferred, value)) {
    throw new Error(`Value is not a valid ${inferred.replace(/_/g, " ")}`);
  }
  return { type: inferred, value };
}

async function runEnrichment(tenantId: string, type: IndicatorType, value: string) {
  await withTenantContext(tenantId, async () => {
    await ensureTenant(tenantMetaForId(tenantId));
  });
  const kinds = applicableEnrichmentKinds(type);
  const credentialMap = new Map<string, Record<string, string>>();
  for (const kind of kinds) {
    credentialMap.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
  }
  return enrichIndicator({
    tenantId,
    indicatorType: type,
    indicatorValue: value,
    resolveCredentials: (kind) => credentialMap.get(kind) ?? {},
  });
}

export async function ideSignUpAction(input: IdeSignupInput) {
  return signUpIdeAccount(input);
}

export async function ideVerifyEmailAction(token: string) {
  const result = await verifyEmailToken(token);
  if (!result) throw new Error("Invalid or expired verification link");
  return result;
}

export async function ideResendVerificationAction(): Promise<{ devLink?: string }> {
  const { session, ctx } = await requireIdeSession();
  if (ctx.emailVerifiedAt) return {};
  const { createEmailVerificationToken, sendVerificationEmail } = await import(
    "@/lib/auth/email-verification"
  );
  const { getDb } = await import("@/lib/db/transaction-context");
  const { withAuthLookupContext } = await import("@/lib/db/tenant-context");
  const user = await withAuthLookupContext(session.userId, async () =>
    getDb().user.findFirst({
      where: { id: session.userId },
      select: { email: true, fullName: true },
    })
  );
  if (!user) throw new Error("Account not found");
  const token = await createEmailVerificationToken(session.userId);
  const delivery = await sendVerificationEmail({
    email: user.email,
    fullName: user.fullName,
    token,
  });
  return { devLink: delivery.devLink };
}

export async function ideUsageSummaryAction() {
  const { session } = await requireIdeSession();
  return getUsageSummaryForUser(session.userId);
}

export async function ideHistoryAction(): Promise<LookupSessionRecord[]> {
  const { session, ctx } = await requireIdeSession();
  return listLookupHistory({
    tenantId: ctx.tenantId,
    userId: session.userId,
    plan: ctx.plan,
  });
}

export async function ideRemoveHistoryAction(sessionId: string): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const removed = await deleteLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    sessionId,
  });
  if (!removed) throw new Error("Lookup session not found");
}

/** Attach the derived (non-persisted) verdict, traits, and intel profile to a record. */
function withDerivedView(record: LookupSessionRecord): LookupSessionWithVerdict {
  const bundle = buildLookupVerdict(record);
  const intel = buildLookupIntel(record);
  return {
    ...record,
    verdict: bundle?.verdict ?? null,
    verdictEvidence: bundle?.evidence ?? [],
    verdictSources: bundle?.sources ?? [],
    verdictChip: bundle?.chip ?? null,
    traits: intel.traits,
    intelProfile: intel.intelProfile,
  };
}

export async function ideLookupAction(input: {
  value: string;
  indicatorType?: IndicatorType;
  sessionId?: string;
}): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
  const { tenantId } = await assertUsageAllowed(session.userId, "lookup");
  const { type, value } = parseLookupValue(input.value, input.indicatorType);

  const enrichment = await runEnrichment(tenantId, type, value);
  const { activityClass, techniqueIds } = inferMitreTechniquesFromEnrichment(enrichment);

  let record: LookupSessionRecord;
  if (input.sessionId) {
    const existing = await getLookupSession(tenantId, session.userId, input.sessionId);
    if (!existing) throw new Error("Lookup session not found");
    // Fresh enrichment invalidates any prior brief — clear it so it re-synthesizes.
    record = await updateLookupSession({
      tenantId,
      sessionId: input.sessionId,
      userId: session.userId,
      enrichment,
      brief: null,
    });
  } else {
    const existing = await findLookupSessionByValue(tenantId, session.userId, value);
    if (existing) {
      record = await updateLookupSession({
        tenantId,
        sessionId: existing.id,
        userId: session.userId,
        enrichment,
        brief: null,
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
    await recordUsageEvent({
      tenantId,
      userId: session.userId,
      kind: "lookup",
      metadata: { sessionId: record.id, value },
    });
  }

  return withDerivedView(record);
}

export async function ideGetSessionAction(
  sessionId: string
): Promise<LookupSessionWithVerdict | null> {
  const { session, ctx } = await requireIdeSession();
  const record = await getLookupSession(ctx.tenantId, session.userId, sessionId);
  if (!record) return null;
  await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
  });
  return withDerivedView(record);
}

export async function ideSaveNotesAction(sessionId: string, notes: string): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
    notes,
  });
}

/**
 * Idempotent brief resolution for a lookup, run automatically when a session
 * opens. Cache-first: reuses the per-session brief, then the shared cross-tenant
 * IDE brief cache (public vendor synthesis), then calls Azure for a fresh
 * synthesis when configured.
 */
export async function ideEnsureBriefAction(
  sessionId: string
): Promise<GenerateIndicatorBriefResponse> {
  const { session, ctx } = await requireIdeSession();
  const tenantId = ctx.tenantId;
  const record = await getLookupSession(tenantId, session.userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  if (record.brief) return record.brief;

  const cached = await getIdeBriefCache(record.indicatorType, record.normalizedValue);
  if (cached) {
    await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: cached });
    return cached;
  }

  // Reuse the same profile builder the UI uses (with VT/AbuseIPDB contexts), so
  // the brief is synthesized from identical facts rather than a thinner profile.
  const { intelProfile } = buildLookupIntel(record);
  if (!intelProfile) throw new Error("Lookup session not found");

  const deterministic: GenerateIndicatorBriefResponse = {
    brief: buildDeterministicAgentBrief(intelProfile),
    suggestedSteps: [],
    thinkingTrace: "",
    source: "deterministic",
    stepsSource: "deterministic",
    configured: false,
  };

  // Briefs are an automatic part of a lookup (already metered), so they aren't
  // separately gated or charged. Upgrade to the LLM synthesis when Azure is
  // configured; the successful result is stored on the session and shared cache.
  if (isAzureOpenAiConfigured()) {
    const toolContext = buildIdeBriefToolContext({
      sessionId,
      indicatorType: record.indicatorType,
      indicatorValue: record.normalizedValue,
      activityClass: record.inferredActivityClass ?? "unknown",
      intelProfile,
    });
    const generated = await generateIndicatorBriefResponse(toolContext, []).catch(
      (error: unknown) => {
        console.error("[ide] brief synthesis failed, using deterministic fallback:", error);
        return null;
      }
    );
    if (generated?.source === "azure") {
      await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: generated });
      await upsertIdeBriefCache({
        indicatorType: record.indicatorType,
        indicatorValue: record.normalizedValue,
        result: generated,
        lastFetchedByTenantId: tenantId,
      });
      return generated;
    }
  }

  await updateLookupSession({ tenantId, sessionId, userId: session.userId, brief: deterministic });
  return deterministic;
}

export async function ideGenerateReportAction(sessionId: string) {
  const { session, ctx } = await requireIdeSession();
  const { tenantId } = await assertUsageAllowed(session.userId, "report");
  const record = await getLookupSession(tenantId, session.userId, sessionId);
  if (!record?.enrichment) throw new Error("Lookup session not found");

  const openContext = buildIdeOpenContext({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    enrichment: record.enrichment,
    activityClass: record.inferredActivityClass ?? "unknown",
  });

  const report = buildIdeLookupReport({
    indicatorType: record.indicatorType,
    indicatorValue: record.normalizedValue,
    activityClass: record.inferredActivityClass ?? "unknown",
    mitreTechniqueIds: record.mitreTechniqueIds,
    openContext,
    enrichment: record.enrichment,
  });

  await recordUsageEvent({ tenantId, userId: session.userId, kind: "report", metadata: { sessionId } });
  return report;
}

export async function ideCompareAction(input: { left: string; right: string }) {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].compare) {
    throw new Error("Compare is not available on your plan");
  }
  const leftParsed = parseLookupValue(input.left);
  const rightParsed = parseLookupValue(input.right);
  await assertUsageAllowed(session.userId, "lookup", 2);

  const [leftEnrichment, rightEnrichment] = await Promise.all([
    runEnrichment(ctx.tenantId, leftParsed.type, leftParsed.value),
    runEnrichment(ctx.tenantId, rightParsed.type, rightParsed.value),
  ]);

  await recordUsageEvent({
    tenantId: ctx.tenantId,
    userId: session.userId,
    kind: "lookup",
    quantity: 2,
    metadata: { compare: true },
  });

  const leftMitre = inferMitreTechniquesFromEnrichment(leftEnrichment);
  const rightMitre = inferMitreTechniquesFromEnrichment(rightEnrichment);

  return {
    left: {
      ...leftParsed,
      enrichment: leftEnrichment,
      openContext: buildIdeOpenContext({
        indicatorType: leftParsed.type,
        indicatorValue: leftParsed.value,
        enrichment: leftEnrichment,
        activityClass: leftMitre.activityClass,
      }),
      mitreTechniqueIds: leftMitre.techniqueIds,
      activityClass: leftMitre.activityClass,
    },
    right: {
      ...rightParsed,
      enrichment: rightEnrichment,
      openContext: buildIdeOpenContext({
        indicatorType: rightParsed.type,
        indicatorValue: rightParsed.value,
        enrichment: rightEnrichment,
        activityClass: rightMitre.activityClass,
      }),
      mitreTechniqueIds: rightMitre.techniqueIds,
      activityClass: rightMitre.activityClass,
    },
  };
}

export async function ideBulkLookupAction(lines: string[]): Promise<{
  results: Array<{ line: number; value: string; sessionId?: string; error?: string }>;
}> {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].bulkLookup) {
    throw new Error("Bulk lookup requires Pro or Max plan");
  }

  const values = lines
    .map((line, index) => ({ line: index + 1, raw: line.trim() }))
    .filter((row) => row.raw.length > 0);

  if (values.length === 0) throw new Error("Paste at least one indicator");
  if (values.length > 50) throw new Error("Maximum 50 indicators per bulk run");

  await assertUsageAllowed(session.userId, "lookup", values.length);

  const results: Array<{ line: number; value: string; sessionId?: string; error?: string }> = [];
  for (const row of values) {
    try {
      const record = await ideLookupAction({ value: row.raw });
      results.push({ line: row.line, value: row.raw, sessionId: record.id });
    } catch (error) {
      results.push({
        line: row.line,
        value: row.raw,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { results };
}

export async function ideConfiguredVendorsAction(): Promise<
  Array<{ kind: string; displayName: string; configured: boolean }>
> {
  const { ctx } = await requireIdeSession();
  const kinds = ["ip", "domain", "url", "hash_sha256"] as IndicatorType[];
  const allKinds = new Set(kinds.flatMap((t) => applicableEnrichmentKinds(t)));
  const rows = await Promise.all(
    [...allKinds].map(async (kind) => {
      const entry = getCatalogEntry(kind);
      return {
        kind,
        displayName: entry?.displayName ?? kind,
        configured: await isServerConfiguredForKind(ctx.tenantId, kind),
      };
    })
  );
  return rows;
}

export async function ideBrowseAction(url: string): Promise<BrowseResult> {
  await requireIdeSession();
  return fetchReadablePage(url);
}

export async function ideRecordAgentMessageAction(): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const { tenantId } = await assertUsageAllowed(session.userId, "agent_message");
  await recordUsageEvent({ tenantId, userId: session.userId, kind: "agent_message" });
}
