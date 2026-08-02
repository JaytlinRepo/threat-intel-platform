import type { LookupHistoryEntry, LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import type { IndicatorReport } from "@/lib/indicator-report";
import { buildIndicatorResponseGuidance } from "@/lib/lookup/indicator-response-guidance";

const MAX_CLAIMS = 40;

/** Compact session payload for MCP / external clients. */
export function toLookupMcpSession(session: LookupSessionWithVerdict) {
  const enrichment = session.enrichment;
  // Response guidance — the "what does this mean for me, and what do I do" layer,
  // composed read-only from the finished verdict + enrichment. Every field is
  // conditional; omitted entirely when there is no verdict to reason about.
  const guidance = session.verdict
    ? buildIndicatorResponseGuidance({
        verdict: session.verdict,
        enrichment,
        indicatorType: session.indicatorType,
        indicatorValue: session.normalizedValue,
        glanceWhy: session.glanceWhy,
        analystOutcome: session.analystOutcome,
      })
    : null;
  return {
    sessionId: session.id,
    type: session.indicatorType,
    value: session.normalizedValue,
    activityClass: session.inferredActivityClass ?? "unknown",
    mitreTechniqueIds: session.mitreTechniqueIds,
    tags: session.tags,
    traits: session.traits,
    score: session.verdictChip
      ? {
          score: session.verdictChip.score,
          uncertaintyLow: session.verdictChip.uncertaintyLow,
          uncertaintyHigh: session.verdictChip.uncertaintyHigh,
          completeness: session.verdictChip.completeness,
          confidence: session.verdictChip.confidence,
          severity: session.verdictChip.severity,
        }
      : null,
    glanceWhy: session.glanceWhy
      ? {
          line: session.glanceWhy.line,
          bucketLabel: session.glanceWhy.bucketLabel,
          lifted: session.glanceWhy.lifted.map((factor) => ({
            sourceName: factor.sourceName,
            phrase: factor.phrase,
            contribution: factor.contribution,
          })),
          heldBack: session.glanceWhy.heldBack
            ? {
                sourceName: session.glanceWhy.heldBack.sourceName,
                phrase: session.glanceWhy.heldBack.phrase,
                contribution: session.glanceWhy.heldBack.contribution,
              }
            : null,
        }
      : null,
    modelVersion: session.verdict?.modelVersion ?? null,
    scoringParamsPinned: Boolean(session.verdict?.scoringParams),
    sources:
      enrichment?.sources.map((source) => ({
        kind: source.kind,
        displayName: source.displayName,
        vendor: source.vendor,
        status: source.status,
        claimCount: source.claims.length,
        message: source.message ?? null,
      })) ?? [],
    claims:
      enrichment?.claims.slice(0, MAX_CLAIMS).map((claim) => ({
        claimType: claim.claimType,
        claimSummary: claim.claimSummary,
        signal: claim.signal,
        sourceConfidence: claim.sourceConfidence,
        observedAt: claim.observedAt,
        assertedAt: claim.assertedAt,
      })) ?? [],
    claimsTruncated: (enrichment?.claims.length ?? 0) > MAX_CLAIMS,
    guidance,
    /** Analyst's recorded disposition for this lookup (null until decided). */
    analystOutcome: session.analystOutcome,
    lastViewedAt: session.lastViewedAt,
    createdAt: session.createdAt,
  };
}

export function toLookupMcpHistory(rows: LookupHistoryEntry[]) {
  return rows.map((row) => ({
    sessionId: row.id,
    type: row.indicatorType,
    value: row.normalizedValue,
    score: row.verdictChip
      ? {
          score: row.verdictChip.score,
          severity: row.verdictChip.severity,
          confidence: row.verdictChip.confidence,
        }
      : null,
    lastViewedAt: row.lastViewedAt,
  }));
}

export function toLookupMcpReport(report: IndicatorReport) {
  return {
    title: report.title,
    headline: report.headline,
    reportSensitivity: report.reportSensitivity,
    maliciousness: report.maliciousnessParagraph,
    assessment: report.assessmentBullets,
    profile: report.profileRows,
    vendors: report.tableRows,
    environment: report.environmentParagraph,
    briefSummary: report.briefSummary ?? null,
    verdict: report.verdict ?? null,
    mitreTechniques: report.mitreTechniques ?? [],
  };
}
