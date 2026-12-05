/**
 * Audience-shaped projections of a full IndicatorReport for printable exports.
 * Projection is lossless on the stored record — only the download/preview view
 * is sliced. Empty sections stay empty so HTML/PDF/React renderers skip them.
 */

import type { IndicatorReport, IndicatorReportProfileRow } from "@/lib/indicator-report";

export type ReportAudience = "executive" | "technical" | "full";

export const REPORT_AUDIENCE_LABEL: Record<ReportAudience, string> = {
  executive: "Executive brief",
  technical: "Technical assessment",
  full: "Full assessment report",
};

export const REPORT_AUDIENCE_OPTIONS: readonly {
  id: ReportAudience;
  label: string;
  blurb: string;
}[] = [
  {
    id: "executive",
    label: "Executive",
    blurb: "Key finding, verdict, and short assessment — no evidence table",
  },
  {
    id: "technical",
    label: "Technical",
    blurb: "Full profile, rationale, observations, and ATT&CK mapping",
  },
  {
    id: "full",
    label: "Full",
    blurb: "Everything including intel brief narrative",
  },
] as const;

const EXECUTIVE_PROFILE_LABELS = new Set([
  "Indicator value",
  "Type",
  "TLP marking",
  "Sensitivity",
  "Suspected activity",
  "Verdict",
  "Threat actors",
  "Campaigns",
]);

const EMPTY_PROFILE_VALUES = new Set(["—", "-", "n/a", "N/A", "none", "None", ""]);

function isUsefulProfileRow(row: IndicatorReportProfileRow): boolean {
  return !EMPTY_PROFILE_VALUES.has(row.value.trim());
}

function withAudienceTitle(report: IndicatorReport, audience: ReportAudience): string {
  const value =
    report.indicatorValue?.trim() ||
    report.title.replace(/^Indicator report · /, "").trim() ||
    "ioc";
  switch (audience) {
    case "executive":
      return `Executive brief · ${value}`;
    case "technical":
      return `Technical assessment · ${value}`;
    case "full":
      return report.title.startsWith("Indicator report")
        ? report.title
        : `Indicator report · ${value}`;
  }
}

/**
 * Slice a full report for an audience. Does not mutate the input.
 * `full` returns a shallow copy with audience stamped for filename/labels.
 */
export function projectReportForAudience(
  report: IndicatorReport,
  audience: ReportAudience
): IndicatorReport {
  const title = withAudienceTitle(report, audience);

  if (audience === "full") {
    return { ...report, title, audience };
  }

  if (audience === "executive") {
    return {
      ...report,
      title,
      audience,
      profileRows: report.profileRows
        .filter((row) => EXECUTIVE_PROFILE_LABELS.has(row.label))
        .filter(isUsefulProfileRow),
      assessmentBullets: report.assessmentBullets.slice(0, 3),
      // Brief narrative is usually the best exec summary when present.
      briefSummary: report.briefSummary,
      briefBullets: (report.briefBullets ?? []).slice(0, 4),
      tableRows: [],
      rationaleLines: undefined,
      mitreTechniques: [],
    };
  }

  // technical — evidence depth without the conversational brief layer
  return {
    ...report,
    title,
    audience,
    briefSummary: undefined,
    briefBullets: undefined,
  };
}

export function reportAudienceFilenameSlug(audience: ReportAudience): string {
  switch (audience) {
    case "executive":
      return "exec";
    case "technical":
      return "technical";
    case "full":
      return "full";
  }
}

export function normalizeReportAudience(raw: string | null | undefined): ReportAudience {
  if (raw === "executive" || raw === "technical" || raw === "full") return raw;
  return "full";
}
