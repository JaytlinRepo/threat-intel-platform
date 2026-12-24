"use server";

import { applicableEnrichmentKinds } from "@/lib/enrichment/applicable-kinds";
import {
  collectRelatedIndicators,
  type RelatedIndicator,
} from "@/lib/enrichment/related-indicators";
import {
  isServerConfiguredForKind,
  resolveServerCredentialsForKind,
} from "@/lib/server/tenant-credentials";
import { withTenantContext, withAuthLookupContext } from "@/lib/db/tenant-context";
import type { GenerateIndicatorBriefResponse } from "@/lib/indicator-brief-generate";
import { isShareableTlp } from "./lookup-share";
import {
  createLookupShare,
  findActiveShareForSession,
  listLookupShares,
  revokeLookupShare,
} from "./lookup-share-repository";
import { getCatalogEntry } from "@/lib/integration-catalog";
import type { IndicatorType, ThreatGroup } from "@/lib/types";
import { buildIdeOpenContext } from "./open-context";
import { inferMitreTechniquesFromEnrichment } from "./mitre-infer";
import {
  assertManualRefreshAllowed,
  EnrichmentRefreshCooldownError,
} from "@/lib/enrichment/refresh-cooldown";
import {
  normalizeLookupAnalystOutcome,
} from "./lookup-analyst-outcome";
import {
  deleteLookupSession,
  getLookupSession,
  updateLookupSession,
  type LookupSessionRecord,
  type LookupSessionWithVerdict,
} from "./lookup-repository";
import { buildCveDossier, loadLinkedIndicatorsFromDb, type CveDossier } from "./cve-dossier";
import { generateCveAssessment, type CveAssessment } from "./cve-assessment";
import { buildMalwareDossier, type MalwareDossier } from "./malware-dossier";
import { generateMalwareAssessment } from "./malware-assessment";
import {
  buildThreatActorDossier,
  type ThreatActorDossier,
  type ThreatActorLinkedIndicator,
} from "./threat-actor-dossier";
import { generateThreatActorAssessment } from "./threat-actor-assessment";
import { listThreatGroupsForApi } from "@/lib/persistence/repositories/threat-groups";
import { getDb } from "@/lib/db/transaction-context";
import {
  getMalwareCatalog,
  normalizeMalwareName,
  resolveMalwareFamily,
} from "@/lib/enrichment/malware-catalog";
import {
  deleteCveLookupSession,
  getCveLookupSession,
  getCveLookupSessionById,
  listCveLookupHistory,
  upsertCveLookupSession,
  type CveLookupSessionRecord,
} from "./cve-lookup-repository";
import {
  deleteMalwareLookupSession,
  getMalwareLookupSessionById,
  listMalwareLookupHistory,
  upsertMalwareLookupSession,
  type MalwareLookupSessionRecord,
} from "./malware-lookup-repository";
import { mergeIdeHistory, type IdeHistoryEntry } from "./history-entry";
import {
  getIdeCveAssessmentCache,
  upsertIdeCveAssessmentCache,
} from "@/lib/persistence/repositories/ide-cve-assessment-cache";
import { normalizeCveId } from "@/lib/platform-feeds/cve-id";
import type { IdeBulkLookupRow } from "./bulk-lookup";
import {
  assertBulkLookupQuotaForActor,
  performBulkLookup,
} from "./bulk-lookup-ops";
import { assertUsageAllowed, recordUsageEvent } from "./usage";
import { ensureLookupBrief } from "./lookup-brief";
import { IDE_PLAN_LIMITS } from "./plans";
import { parseLookupInput } from "./lookup-quota";
import type { LookupSuggestion } from "./lookup-suggest";
import {
  formatLookupAuthorName,
  validateLookupRemarkInput,
  type LookupRemarkListResult,
  type LookupRemarkPostResult,
} from "./community-remarks";
import {
  listLookupCommunityRemarks,
  postLookupCommunityRemark,
} from "./community-remark-repository";
import {
  performBuildLookupReport,
  performGenerateLookupReport,
  performGetLookupSession,
  performLookup,
  performLookupHistory,
  performSuggestLookup,
  runLookupEnrichment,
  withLookupDerivedView,
} from "./lookup-ops";
import { requireIdeSession } from "./actions-session";
import { scheduleLookupLedgerSnapshot } from "@/lib/outcome-ledger/lookup-snapshot";
import { scheduleAnalystCalibrationSample } from "@/lib/outcome-ledger/analyst-label";

async function runEnrichment(
  tenantId: string,
  type: IndicatorType,
  value: string,
  options?: { bypassCache?: boolean }
) {
  return runLookupEnrichment(tenantId, type, value, options);
}

/**
 * Expand a node in the relationship graph: enrich the given indicator (cache-first
 * — no vendor call when it was pulled in the last 7 days) and return its related
 * peers. Gated by the daily lookup cap so graph exploration can't run unbounded,
 * but not itself billed as a lookup.
 */
export async function ideExpandRelatedAction(input: {
  value: string;
  type: IndicatorType;
}): Promise<{ related: RelatedIndicator[] }> {
  const { session, ctx } = await requireIdeSession();
  await assertUsageAllowed(session.userId, "lookup");
  const enrichment = await runLookupEnrichment(ctx.tenantId, input.type, input.value);
  return { related: collectRelatedIndicators(enrichment) };
}

export async function ideHistoryAction(): Promise<IdeHistoryEntry[]> {
  const { ctx } = await requireIdeSession();
  // Share ONE tenant transaction across all three reads. Each list* helper is
  // re-entrant on withTenantContext (reuses the active tx), so this collapses
  // three concurrent interactive transactions — which intermittently exhausted
  // the pool / hit the acquisition timeout ("Couldn't load history") — into a
  // single connection. Queries run sequentially: a Prisma interactive tx does
  // not allow concurrent queries on the same client. All three are fast indexed
  // reads (take 50, ordered by lastViewedAt), well within the 5s window.
  return withTenantContext(ctx.tenantId, async () => {
    const indicators = await performLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    }, ctx.plan);
    const cves = await listCveLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    const malware = await listMalwareLookupHistory({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
    });
    return mergeIdeHistory(indicators, cves, malware);
  });
}

export async function ideRemoveHistoryAction(input: {
  kind: "indicator" | "cve" | "malware";
  sessionId: string;
}): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const args = {
    tenantId: ctx.tenantId,
    userId: session.userId,
    sessionId: input.sessionId,
  };
  const removed =
    input.kind === "cve"
      ? await deleteCveLookupSession(args)
      : input.kind === "malware"
        ? await deleteMalwareLookupSession(args)
        : await deleteLookupSession(args);
  if (!removed) throw new Error("Lookup session not found");
}

/** Reopen a CVE history row — free (session already exists). */
export async function ideGetCveSessionAction(
  sessionId: string
): Promise<CveLookupSessionRecord | null> {
  const { session, ctx } = await requireIdeSession();
  const existing = await getCveLookupSessionById(
    ctx.tenantId,
    session.userId,
    sessionId
  );
  if (!existing) return null;
  if (existing.dossier?.found) return existing;

  const dossier = await loadCveDossierForAction(existing.cveId, ctx.tenantId);
  return upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId: existing.cveId,
    dossier,
  });
}

/** Typeahead over user history and the shared vendor enrichment cache — no billing. */
export async function ideSuggestLookupAction(input: {
  prefix: string;
}): Promise<LookupSuggestion[]> {
  const { session, ctx } = await requireIdeSession();
  return performSuggestLookup(
    { tenantId: ctx.tenantId, userId: session.userId },
    input.prefix
  );
}

/** Attach the derived (non-persisted) verdict, traits, and intel profile to a record. */
function withDerivedView(record: LookupSessionRecord): LookupSessionWithVerdict {
  return withLookupDerivedView(record);
}

export async function ideLookupAction(input: {
  value: string;
  indicatorType?: IndicatorType;
  sessionId?: string;
  /** When true, re-query vendors without billing a lookup quota. */
  refresh?: boolean;
}): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
  // Whitelist only — never forward a client `prepaid` flag (would skip quota,
  // account-verification, and metering inside performLookup).
  return performLookup(
    { tenantId: ctx.tenantId, userId: session.userId },
    {
      value: input.value,
      indicatorType: input.indicatorType,
      sessionId: input.sessionId,
      refresh: input.refresh,
    }
  );
}

/** Search by CVE — returns a reference dossier (NVD / KEV / EPSS + linked IOCs)
 *  instead of an IOC verdict. Linked-indicator lookup is tenant-scoped by an
 *  explicit tenantId filter (IndicatorCveLink carries no RLS policy). */
/**
 * Build a CVE dossier for an action. The vendor-key read + linked-indicator DB
 * read each run in their own short tenant-context transaction; the NVD/KEV/EPSS/
 * OTX network I/O runs OUTSIDE any transaction (they'd blow the 5s interactive-
 * transaction budget — see withTenantContext).
 */
async function loadCveDossierForAction(cveId: string, tenantId: string): Promise<CveDossier> {
  const otxApiKey = await withTenantContext(tenantId, () =>
    resolveServerCredentialsForKind(tenantId, "alienvault_otx", []).then((c) => c.apiKey)
  );
  return buildCveDossier(cveId, {
    otxApiKey,
    loadLinks: (id) => withTenantContext(tenantId, () => loadLinkedIndicatorsFromDb(id, tenantId)),
  });
}

export async function ideCveDossierAction(input: {
  cveId: string;
}): Promise<{ dossier: CveDossier; sessionId: string }> {
  const { session, ctx } = await requireIdeSession();
  const cveId = normalizeCveId(input.cveId);
  const existing = await getCveLookupSession(ctx.tenantId, session.userId, cveId);
  // First search burns one shared Usage unit (same pool as IOC lookups).
  // Reopening an existing CVE session is free, matching indicator history.
  if (!existing) {
    await assertUsageAllowed(session.userId, "lookup");
  }

  const dossier = await loadCveDossierForAction(cveId, ctx.tenantId);
  const record = await upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId: dossier.cveId,
    dossier,
  });

  if (!existing) {
    await recordUsageEvent({
      tenantId: ctx.tenantId,
      userId: session.userId,
      kind: "lookup",
      metadata: { cveId: dossier.cveId, kind: "cve" },
    });
  }
  return { dossier, sessionId: record.id };
}

/**
 * On-demand AI assessment for a CVE — cache-first (session → shared cache →
 * LLM). Bundled with the CVE lookup (already metered), like indicator briefs.
 */
export async function ideCveAssessmentAction(input: {
  cveId: string;
}): Promise<CveAssessment | null> {
  const { session, ctx } = await requireIdeSession();
  const cveId = normalizeCveId(input.cveId);

  const existing = await getCveLookupSession(ctx.tenantId, session.userId, cveId);
  if (existing?.assessment) return existing.assessment;

  const cached = await getIdeCveAssessmentCache(cveId);
  if (cached) {
    await upsertCveLookupSession({
      tenantId: ctx.tenantId,
      userId: session.userId,
      cveId,
      assessment: cached,
    });
    return cached;
  }

  const dossier =
    existing?.dossier?.found
      ? existing.dossier
      : await loadCveDossierForAction(cveId, ctx.tenantId);
  if (!dossier.found) return null;

  const assessment = await generateCveAssessment(dossier);
  if (!assessment) return null;

  await upsertIdeCveAssessmentCache({
    cveId,
    assessment,
    lastFetchedByTenantId: ctx.tenantId,
  });
  await upsertCveLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    cveId,
    dossier,
    assessment,
  });
  return assessment;
}

/** Resolve the abuse.ch Auth-Key (used by ThreatFox + MalwareBazaar). */
async function resolveAbuseChKey(tenantId: string): Promise<string | undefined> {
  return withTenantContext(tenantId, () =>
    resolveServerCredentialsForKind(tenantId, "abuse_ch", []).then((c) => c.apiKey)
  );
}

/** Search by malware family — ThreatFox catalog resolution → live IOCs + samples.
 *  Found families persist as a session so they appear in history and can reopen. */
export async function ideMalwareDossierAction(input: {
  query: string;
}): Promise<{ dossier: MalwareDossier; sessionId: string | null }> {
  const { session, ctx } = await requireIdeSession();
  const apiKey = await resolveAbuseChKey(ctx.tenantId);
  const dossier = await buildMalwareDossier(input.query, { apiKey });
  if (!dossier.found || !dossier.family) {
    return { dossier, sessionId: null };
  }
  const record = await upsertMalwareLookupSession({
    tenantId: ctx.tenantId,
    userId: session.userId,
    familyId: dossier.family.id,
    familyName: dossier.family.printable,
    dossier,
  });
  return { dossier, sessionId: record.id };
}

/** Reopen a malware history row — free (session already exists). */
export async function ideGetMalwareSessionAction(
  sessionId: string
): Promise<MalwareLookupSessionRecord | null> {
  const { session, ctx } = await requireIdeSession();
  return getMalwareLookupSessionById(ctx.tenantId, session.userId, sessionId);
}

/** On-demand AI assessment for a malware family — web-search grounded synthesis. */
export async function ideMalwareAssessmentAction(input: {
  query: string;
}): Promise<CveAssessment | null> {
  const { ctx } = await requireIdeSession();
  const apiKey = await resolveAbuseChKey(ctx.tenantId);
  const dossier = await buildMalwareDossier(input.query, { apiKey });
  if (!dossier.found) return null;
  return generateMalwareAssessment(dossier);
}

/** Load tenant-curated actors (for motivation/origin overlay) under RLS. */
async function loadTenantThreatGroups(tenantId: string): Promise<ThreatGroup[]> {
  return withTenantContext(tenantId, async () => {
    const { rows } = await listThreatGroupsForApi(tenantId, { limit: 500 });
    return rows;
  });
}

/** Tenant indicators tagged with the resolved actor's group id (RLS-scoped). */
async function loadActorLinkedIndicators(
  tenantId: string,
  groupId: string
): Promise<ThreatActorLinkedIndicator[]> {
  return withTenantContext(tenantId, async () => {
    const rows = await getDb().indicator.findMany({
      where: { threatGroupIds: { has: groupId }, deletedAt: null },
      select: { id: true, type: true, value: true },
      take: 50,
    });
    return rows.map((row) => ({
      indicatorId: row.id,
      type: row.type as IndicatorType,
      value: row.value,
    }));
  });
}

/** Search by threat actor — MITRE ATT&CK group index + tenant curation overlay.
 *  Actors are CONTEXT, never scored; lookups are ephemeral (no persisted session). */
export async function ideThreatActorDossierAction(input: {
  query: string;
}): Promise<{ dossier: ThreatActorDossier; sessionId: string | null }> {
  const { ctx } = await requireIdeSession();
  const localGroups = await loadTenantThreatGroups(ctx.tenantId);
  const dossier = await buildThreatActorDossier(input.query, {
    localGroups,
    loadLinkedIndicators: (groupId) => loadActorLinkedIndicators(ctx.tenantId, groupId),
  });
  return { dossier, sessionId: null };
}

/** On-demand AI assessment for a threat actor — web-search grounded synthesis. */
export async function ideThreatActorAssessmentAction(input: {
  query: string;
}): Promise<CveAssessment | null> {
  const { ctx } = await requireIdeSession();
  const localGroups = await loadTenantThreatGroups(ctx.tenantId);
  const dossier = await buildThreatActorDossier(input.query, {
    localGroups,
    loadLinkedIndicators: (groupId) => loadActorLinkedIndicators(ctx.tenantId, groupId),
  });
  if (!dossier.found) return null;
  return generateThreatActorAssessment(dossier);
}

/**
 * Alternate names for attributed malware families, from the ThreatFox catalog
 * (data-driven, not a hand-kept map). Lets "Related reporting" also match
 * coverage written under a family's alias — e.g. an indicator attributed to
 * "Escobar" still matches an advisory that only says "Aberebot". Returns the
 * printable + every alias, minus the name we already have. Empty when the
 * abuse.ch key is unset or the family is unknown — the caller degrades to the
 * un-expanded needles.
 */
export async function ideMalwareFamilyAliasesAction(input: {
  families: string[];
}): Promise<string[]> {
  if (input.families.length === 0) return [];
  try {
    const { ctx } = await requireIdeSession();
    const apiKey = await resolveAbuseChKey(ctx.tenantId);
    const catalog = await getMalwareCatalog({ apiKey });
    const out = new Set<string>();
    for (const family of input.families) {
      const entry = resolveMalwareFamily(family, catalog);
      if (!entry) continue;
      const have = normalizeMalwareName(family);
      for (const name of [entry.printable, ...entry.aliases]) {
        if (normalizeMalwareName(name) !== have) out.add(name);
      }
    }
    return [...out];
  } catch {
    return [];
  }
}

export async function ideRefreshEnrichmentAction(
  sessionId: string
): Promise<LookupSessionWithVerdict> {
  const { session, ctx } = await requireIdeSession();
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
    metadata: { sessionId },
  });
  const view = withDerivedView(record);
  scheduleLookupLedgerSnapshot(ctx.tenantId, view);
  return view;
}

export { EnrichmentRefreshCooldownError };

export async function ideGetSessionAction(
  sessionId: string
): Promise<LookupSessionWithVerdict | null> {
  const { session, ctx } = await requireIdeSession();
  return performGetLookupSession(
    { tenantId: ctx.tenantId, userId: session.userId },
    sessionId
  );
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

export async function ideSaveAnalystOutcomeAction(
  sessionId: string,
  outcome: string | null
): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  const normalized =
    outcome === null || outcome === ""
      ? null
      : normalizeLookupAnalystOutcome(outcome);
  if (outcome && outcome !== "" && !normalized) {
    throw new Error("Choose a valid outcome");
  }

  // Read the prior state so we can tell first capture from a re-label.
  const existing = await getLookupSession(ctx.tenantId, session.userId, sessionId);

  await updateLookupSession({
    tenantId: ctx.tenantId,
    sessionId,
    userId: session.userId,
    analystOutcome: normalized,
  });

  // Calibration bridge: the FIRST time an analyst records a disposition, deposit
  // it into the calibration corpus as an OBSERVED (non-rubric) label, tagged
  // labelSource="analyst" so it never blends with the oracle-reveal stream.
  // First-capture only — a later re-label doesn't re-emit (the anonymized sample
  // can't be superseded), which keeps the cross-tenant table from being flooded.
  if (existing && !existing.analystOutcome && normalized) {
    scheduleAnalystCalibrationSample(withDerivedView(existing), normalized);
  }
}

export async function ideListCommunityRemarksAction(input: {
  indicatorType: IndicatorType;
  normalizedValue: string;
}): Promise<LookupRemarkListResult> {
  await requireIdeSession();
  try {
    const remarks = await listLookupCommunityRemarks({
      indicatorType: input.indicatorType,
      normalizedValue: input.normalizedValue,
    });
    return { remarks, unavailable: false };
  } catch (error) {
    console.error("[ide] failed to list community remarks:", error);
    return { remarks: [], unavailable: true };
  }
}

export async function idePostCommunityRemarkAction(input: {
  sessionId: string;
  remarkKind: string;
  body: string;
  observedAt?: string | null;
}): Promise<LookupRemarkPostResult> {
  const { session, ctx } = await requireIdeSession();

  const validated = validateLookupRemarkInput({
    remarkKind: input.remarkKind,
    body: input.body,
    observedAt: input.observedAt,
  });
  if (!validated.ok) return { ok: false, error: validated.error };

  try {
    const record = await getLookupSession(ctx.tenantId, session.userId, input.sessionId);
    if (!record) return { ok: false, error: "This lookup is no longer available." };

    const { getDb } = await import("@/lib/db/transaction-context");
    const profile = await withAuthLookupContext(session.userId, async () =>
      getDb().user.findFirst({
        where: { id: session.userId },
        select: { fullName: true },
      })
    );
    const authorName = formatLookupAuthorName(profile?.fullName ?? "");

    const result = await postLookupCommunityRemark({
      indicatorType: record.indicatorType,
      normalizedValue: record.normalizedValue,
      userId: session.userId,
      authorName,
      remarkKind: validated.remarkKind,
      body: validated.body,
      observedAt: validated.observedAt,
    });
    if (!result.ok) return result;
    return { ok: true, remark: result.record, deduped: result.deduped };
  } catch (error) {
    console.error("[ide] failed to post community remark:", error);
    return { ok: false, error: "Couldn't save your remark. Please try again." };
  }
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
  return ensureLookupBrief(
    { tenantId: ctx.tenantId, userId: session.userId },
    sessionId
  );
}

/** Build the report for a session (no metering) — shared by report + share. */
async function buildReportForSession(
  tenantId: string,
  userId: string,
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  return performBuildLookupReport(
    { tenantId, userId },
    sessionId,
    reportSensitivity,
    (id) => ideEnsureBriefAction(id)
  );
}

export async function ideGenerateReportAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session, ctx } = await requireIdeSession();
  return performGenerateLookupReport(
    { tenantId: ctx.tenantId, userId: session.userId },
    sessionId,
    reportSensitivity,
    (id) => ideEnsureBriefAction(id)
  );
}

/** Return the owner's active share for a session, if one exists. */
export async function ideGetActiveShareLinkAction(sessionId: string) {
  const { session, ctx } = await requireIdeSession();
  return findActiveShareForSession(ctx.tenantId, session.userId, sessionId);
}

/**
 * Create a public read-only share link for a lookup report.
 * Reuses an existing active link for the same session (no extra report quota).
 */
export async function ideCreateShareLinkAction(
  sessionId: string,
  reportSensitivity?: import("@/lib/types").Sensitivity
) {
  const { session, ctx } = await requireIdeSession();
  const existing = await findActiveShareForSession(ctx.tenantId, session.userId, sessionId);
  if (existing) return existing;

  const { tenantId } = await assertUsageAllowed(session.userId, "report");
  const { record, report } = await buildReportForSession(
    tenantId,
    session.userId,
    sessionId,
    reportSensitivity
  );

  if (!isShareableTlp(report.reportSensitivity)) {
    throw new Error(
      "TLP:RED reports can't be shared to a public link. Lower the marking to share."
    );
  }

  const summary = await createLookupShare({
    tenantId,
    userId: session.userId,
    sessionId,
    snapshot: {
      indicatorType: record.indicatorType,
      indicatorValue: record.normalizedValue,
      tlp: report.reportSensitivity,
      report,
    },
  });
  await recordUsageEvent({
    tenantId,
    userId: session.userId,
    kind: "report",
    metadata: { sessionId, shared: true },
  });
  return summary;
}

export async function ideRevokeShareLinkAction(token: string): Promise<{ revoked: boolean }> {
  const { session, ctx } = await requireIdeSession();
  const revoked = await revokeLookupShare(ctx.tenantId, session.userId, token);
  return { revoked };
}

export async function ideListShareLinksAction() {
  const { session, ctx } = await requireIdeSession();
  return listLookupShares(ctx.tenantId, session.userId);
}

export async function ideCompareAction(input: { left: string; right: string }) {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].compare) {
    throw new Error("Compare is not available on your plan");
  }
  const leftParsed = parseLookupInput(input.left);
  const rightParsed = parseLookupInput(input.right);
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

export async function idePrepareBulkLookupAction(lines: string[]): Promise<void> {
  const { session, ctx } = await requireIdeSession();
  if (!IDE_PLAN_LIMITS[ctx.plan].bulkLookup) {
    throw new Error("Bulk lookup requires Pro or Max plan");
  }

  const values = lines.map((line) => line.trim()).filter(Boolean);
  if (values.length === 0) throw new Error("Paste at least one indicator");
  if (values.length > 50) throw new Error("Maximum 50 indicators per bulk run");

  await assertBulkLookupQuotaForActor(
    { tenantId: ctx.tenantId, userId: session.userId },
    values
  );
}

export async function ideBulkLookupAction(lines: string[]): Promise<{
  results: IdeBulkLookupRow[];
}> {
  const { session, ctx } = await requireIdeSession();
  const { results } = await performBulkLookup(
    { tenantId: ctx.tenantId, userId: session.userId },
    lines
  );
  return { results };
}

export async function ideConfiguredVendorsAction(): Promise<
  Array<{ kind: string; displayName: string; configured: boolean }>
> {
  const { ctx } = await requireIdeSession();
  const kinds = ["ip", "domain", "url", "hash_sha256"] as IndicatorType[];
  const allKinds = new Set(kinds.flatMap((t) => applicableEnrichmentKinds(t)));
  // isServerConfiguredForKind reads Integration (strict FORCE RLS); run inside
  // tenant context so the vendor-key read sees app.tenant_id (otherwise getDb()
  // uses the bare client and legacy inline-auth rows return empty).
  const rows = await withTenantContext(ctx.tenantId, () =>
    Promise.all(
      [...allKinds].map(async (kind) => {
        const entry = getCatalogEntry(kind);
        return {
          kind,
          displayName: entry?.displayName ?? kind,
          configured: await isServerConfiguredForKind(ctx.tenantId, kind),
        };
      })
    )
  );
  return rows;
}
