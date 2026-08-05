// Derive AbuseIPDB verbose check context from persisted evidence or fresh enrichment.

import type { AbuseIPDBIndicatorContext, AbuseIPDBReportRow } from "../connectors/abuseipdb-types";
import { ABUSEIPDB_CATEGORIES, abuseipdbCategoryName } from "../connectors/abuseipdb-categories";
import {
  classifyAbuseIPDBActivity,
  parseReportClaimToRow,
} from "../connectors/abuseipdb-activity";
import { sourceIdForKind } from "../integration-catalog";
import type { EnrichmentResult } from "./types";
import type { Evidence } from "../types";

const ABUSEIPDB_SOURCE_ID = sourceIdForKind("abuseipdb");

const NETWORK_PREFIX = /^AbuseIPDB network:\s*/i;

function mergeContext(
  base: AbuseIPDBIndicatorContext | null,
  patch: Partial<AbuseIPDBIndicatorContext>
): AbuseIPDBIndicatorContext {
  return {
    abuseConfidenceScore: patch.abuseConfidenceScore ?? base?.abuseConfidenceScore ?? 0,
    totalReports: patch.totalReports ?? base?.totalReports ?? 0,
    numDistinctUsers: patch.numDistinctUsers ?? base?.numDistinctUsers,
    maxAgeInDays: patch.maxAgeInDays ?? base?.maxAgeInDays,
    lastReportedAt: patch.lastReportedAt ?? base?.lastReportedAt,
    countryCode: patch.countryCode ?? base?.countryCode,
    countryName: patch.countryName ?? base?.countryName,
    usageType: patch.usageType ?? base?.usageType,
    isp: patch.isp ?? base?.isp,
    domain: patch.domain ?? base?.domain,
    isWhitelisted: patch.isWhitelisted ?? base?.isWhitelisted,
    isTor: patch.isTor ?? base?.isTor,
    hostnames: patch.hostnames ?? base?.hostnames,
    categorySummary: patch.categorySummary ?? base?.categorySummary ?? [],
    reports: patch.reports ?? base?.reports ?? [],
    activityProfile: patch.activityProfile ?? base?.activityProfile,
  };
}

/** Parse `(90d)` / `(365d)` window labels from claim summaries. */
function parseMaxAgeInDays(summary: string): number | undefined {
  const match = summary.match(/\((\d+)d\)/i);
  return match ? Number(match[1]) : undefined;
}

function formatWindowSuffix(maxAgeInDays: number | undefined): string {
  return maxAgeInDays != null ? ` (${maxAgeInDays}d)` : "";
}

/**
 * Persistently stored network claims may predate window labels. When a sibling
 * reputation claim (or this string) carries `(90d)` / `(365d)`, stamp the same
 * window onto unlabeled "distinct reporters" so the Intel tab doesn't look
 * self-contradictory.
 */
export function withAbuseipdbWindowLabels(
  claimValue: string,
  siblingClaimValues: string[] = []
): string {
  if (!/\bdistinct reporters?\b/i.test(claimValue)) return claimValue;
  if (/\bdistinct reporters?\s*\(\d+d\)/i.test(claimValue)) return claimValue;

  const windowMatch =
    claimValue.match(/\((\d+)d\)/i) ??
    siblingClaimValues.map((v) => v.match(/\((\d+)d\)/i)).find(Boolean) ??
    null;
  const days = windowMatch?.[1];
  if (!days) return claimValue;

  return claimValue.replace(
    /(\d+\s+distinct reporters?)(?!\s*\(\d+d\))/i,
    `$1 (${days}d)`
  );
}

/** Re-derive the activity profile when it wasn't carried in from hints. */
function withDerivedActivityProfile(
  context: AbuseIPDBIndicatorContext
): AbuseIPDBIndicatorContext {
  if (context.activityProfile) return context;
  const profile = classifyAbuseIPDBActivity(context.reports, context.categorySummary);
  return profile ? { ...context, activityProfile: profile } : context;
}

function parseReputationSummary(summary: string): Partial<AbuseIPDBIndicatorContext> {
  const scoreMatch = summary.match(/(\d+)% abuse confidence/);
  const reportsMatch = summary.match(/(\d+) reports?/);
  const countryMatch = summary.match(/\b([A-Z]{2})\b/);
  return {
    abuseConfidenceScore: scoreMatch ? Number(scoreMatch[1]) : undefined,
    totalReports: reportsMatch ? Number(reportsMatch[1]) : undefined,
    maxAgeInDays: parseMaxAgeInDays(summary),
    countryCode: countryMatch?.[1],
  };
}

function parseNetworkSummary(summary: string): Partial<AbuseIPDBIndicatorContext> {
  const body = summary.replace(NETWORK_PREFIX, "");
  const categoryMatch = body.match(/categories:\s*(.+)$/i);
  const categorySummary =
    categoryMatch?.[1]
      ?.split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const m = part.match(/^(.+?)\s*\((\d+)\)$/);
        if (!m) return null;
        const name = m[1].trim();
        const id =
          Number(
            Object.entries(ABUSEIPDB_CATEGORIES).find(([, n]) => n === name)?.[0] ?? 0
          );
        return { id: Number(id), name, count: Number(m[2]) };
      })
      .filter((row): row is { id: number; name: string; count: number } => row !== null) ?? [];

  const tor = /\bTor exit\b/i.test(body);
  const whitelisted = /\bwhitelisted\b/i.test(body);
  const domainMatch = body.match(/PTR\s+(\S+)/i);
  const hostnamesMatch = body.match(/hostnames:\s*(.+?)(?:\s*·|$)/i);
  const reportersMatch = body.match(/(\d+)\s+distinct reporter/i);

  return {
    isTor: tor || undefined,
    isWhitelisted: whitelisted || undefined,
    domain: domainMatch?.[1],
    hostnames: hostnamesMatch?.[1]?.split(",").map((h) => h.trim()).filter(Boolean),
    numDistinctUsers: reportersMatch ? Number(reportersMatch[1]) : undefined,
    maxAgeInDays: parseMaxAgeInDays(body),
    categorySummary: categorySummary.length > 0 ? categorySummary : undefined,
  };
}

// Single canonical parser lives in the connector layer (parseReportClaimToRow);
// here we just supply the observedAt as the reportedAt.
function parseReportSummary(summary: string, observedAt: string): AbuseIPDBReportRow | null {
  return parseReportClaimToRow(summary, observedAt);
}

export function abuseipdbContextFromEvidence(
  indicatorId: string,
  evidence: Evidence[]
): AbuseIPDBIndicatorContext | null {
  const rows = evidence.filter(
    (e) => e.subjectId === indicatorId && e.sourceId === ABUSEIPDB_SOURCE_ID
  );
  if (rows.length === 0) return null;

  let context: AbuseIPDBIndicatorContext | null = null;
  const reports: AbuseIPDBReportRow[] = [];

  for (const ev of rows) {
    if (ev.claimType === "reputation_assertion") {
      context = mergeContext(context, parseReputationSummary(ev.claimValue));
    }
    if (ev.claimType === "network_telemetry") {
      context = mergeContext(context, parseNetworkSummary(ev.claimValue));
    }
    if (ev.claimType === "human_analyst_assertion") {
      const report = parseReportSummary(ev.claimValue, ev.observedAt);
      if (report) reports.push(report);
    }
  }

  if (!context && reports.length === 0) return null;

  const merged = mergeContext(context, { reports });
  if (
    merged.abuseConfidenceScore === 0 &&
    merged.totalReports === 0 &&
    merged.reports.length === 0 &&
    !merged.countryCode &&
    !merged.isp
  ) {
    return null;
  }

  return withDerivedActivityProfile(merged);
}

export function abuseipdbContextFromEnrichment(
  enrichment: EnrichmentResult | null
): AbuseIPDBIndicatorContext | null {
  if (!enrichment) return null;

  const source = enrichment.sources.find((s) => s.kind === "abuseipdb");
  if (!source || source.status !== "success" || source.claims.length === 0) return null;

  const fromHints = source.claims.find((c) => c.hints?.abuseipdb)?.hints?.abuseipdb;
  if (fromHints) return fromHints;

  let context: AbuseIPDBIndicatorContext | null = null;
  const reports: AbuseIPDBReportRow[] = [];

  for (const claim of source.claims) {
    if (claim.claimType === "reputation_assertion") {
      context = mergeContext(context, parseReputationSummary(claim.claimSummary));
    }
    if (claim.claimType === "network_telemetry") {
      context = mergeContext(context, parseNetworkSummary(claim.claimSummary));
    }
    if (claim.claimType === "human_analyst_assertion") {
      const report = parseReportSummary(claim.claimSummary, claim.observedAt);
      if (report) reports.push(report);
    }
  }

  if (!context && reports.length === 0) return null;
  return withDerivedActivityProfile(mergeContext(context, { reports }));
}

export function abuseipdbMetadataSummary(context: AbuseIPDBIndicatorContext): string | undefined {
  const parts: string[] = [];
  if (context.countryName || context.countryCode) {
    parts.push([context.countryName, context.countryCode].filter(Boolean).join(" "));
  }
  if (context.usageType) parts.push(context.usageType);
  if (context.isp) parts.push(context.isp);
  if (context.domain) parts.push(`PTR ${context.domain}`);
  if (context.hostnames?.length) parts.push(`hostnames: ${context.hostnames.join(", ")}`);
  if (context.numDistinctUsers != null) {
    parts.push(
      `${context.numDistinctUsers} distinct reporter${context.numDistinctUsers === 1 ? "" : "s"}${formatWindowSuffix(context.maxAgeInDays)}`
    );
  }
  if (context.isTor) parts.push("Tor exit");
  if (context.isWhitelisted) parts.push("whitelisted");
  if (context.activityProfile) parts.push(context.activityProfile.summary);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function abuseipdbCategoryLabel(id: number): string {
  return abuseipdbCategoryName(id);
}
