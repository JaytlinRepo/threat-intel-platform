// Single-indicator analyst report — CTI-style layout: IOC profile, key finding,
// maliciousness assessment, environment context, and observation table.

import {
  environmentSeenScopeLabel,
  formatEnvironmentSeenRange,
} from "@/lib/environment-seen-display";
import { indicatorDescription } from "@/lib/indicator-description";
import type { IndicatorIntelProfile } from "@/lib/indicator-intel-profile";
import type {
  IndicatorEnvironmentSeen,
  SourceObservationRow,
} from "@/lib/indicator-observations";
import { BRAND_APP_URL, BRAND_WORDMARK } from "@/lib/brand-constants";
import {
  REPORT_AUDIENCE_LABEL,
  reportAudienceFilenameSlug,
  type ReportAudience,
} from "@/lib/report/audience";
import { bucketFromScore, bucketLabel, SCORE_MAX } from "@/lib/scoring";
import { formatObservedAt } from "@/lib/utils";
import type { Campaign, Indicator, IndicatorType, Sensitivity, ThreatGroup, Verdict } from "@/lib/types";

export type { ReportAudience } from "@/lib/report/audience";

export const REPORT_TLP_ROW_LABEL = "TLP marking";

export interface IndicatorReportTableRow {
  indicator: string;
  type: string;
  source: string;
  firstObserved: string;
  lastObserved: string;
}

export interface IndicatorReportProfileRow {
  label: string;
  value: string;
}

/** Structured verdict for the report header banner + STIX export. */
export interface IndicatorReportVerdict {
  score: number;
  severityLabel: string;
  uncertaintyLow: number;
  uncertaintyHigh: number;
  /** 0–100, from verdict completeness. */
  confidence: number;
}

export interface IndicatorReport {
  title: string;
  generatedAt: string;
  /** TLP marking chosen for this report export. */
  reportSensitivity: Sensitivity;
  /** Bottom-line finding — CTI executive summary line. */
  headline: string;
  /** Indicator value + type — needed for STIX / Navigator export. */
  indicatorValue?: string;
  indicatorType?: IndicatorType;
  /** Numeric verdict for the header banner (optional on legacy reports). */
  verdict?: IndicatorReportVerdict;
  /** MITRE ATT&CK technique IDs mapped to this indicator. */
  mitreTechniques?: string[];
  profileRows: IndicatorReportProfileRow[];
  maliciousnessParagraph: string;
  assessmentBullets: string[];
  environmentParagraph: string;
  tableRows: IndicatorReportTableRow[];
  /** Optional analyst brief carried from Lookup (narrative synthesis + bullets). */
  briefSummary?: string;
  briefBullets?: string[];
  /** Scoring engine version pinned for this dossier. */
  engineVersion?: string;
  /** Analyst who produced the assessment. */
  analystName?: string;
  /** Reviewer who attested (when dual-control sign-off is present). */
  reviewerName?: string;
  reviewerAttestedAt?: string;
  /** Compact Layer-1 rationale lines for the examiner PDF. */
  rationaleLines?: string[];
  /** Set when projected for a printable audience (exec / technical / full). */
  audience?: ReportAudience;
}

/** Persisted snapshot when an analyst generates a report for an indicator. */
export interface IndicatorReportRecord {
  id: string;
  indicatorId: string;
  generatedAt: string;
  generatedBy: string;
  generatedByName?: string;
  payload: IndicatorReport;
}

export interface BuildIndicatorReportInput {
  indicator: Indicator;
  verdict: Verdict;
  intelProfile: IndicatorIntelProfile;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  environmentSeen: IndicatorEnvironmentSeen;
  environmentScopeHubView: boolean;
  sourceObservationRollup: SourceObservationRow[];
  internalObsTotal: number;
  evidenceCount?: number;
  generatedAt?: string;
  /** TLP for this report; defaults to the indicator record sensitivity. */
  reportSensitivity?: Sensitivity;
  analystName?: string;
  reviewerName?: string;
  reviewerAttestedAt?: string;
}

function humanIndicatorType(type: IndicatorType): string {
  const labels: Record<IndicatorType, string> = {
    ip: "IP address",
    domain: "Domain",
    url: "URL",
    hash_sha256: "SHA-256 hash",
    hash_md5: "MD5 hash",
    email: "Email address",
  };
  return labels[type] ?? type;
}

function humanActivityClass(activityClass: string): string {
  if (activityClass === "c2") return "Command and control (C2)";
  if (activityClass === "ddos") return "DDoS";
  return activityClass.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatReportTimestamp(iso?: string): string {
  if (!iso) return "—";
  try {
    return formatObservedAt(iso);
  } catch {
    return iso;
  }
}

function environmentSourceRows(rollup: SourceObservationRow[]): SourceObservationRow[] {
  return rollup.filter((row) => row.category === "internal");
}

function threatActorNames(indicator: Indicator, groups: ThreatGroup[]): string {
  const names = indicator.threatGroupIds
    .map((id) => groups.find((g) => g.id === id)?.canonicalName)
    .filter(Boolean);
  return names.length > 0 ? names.join(", ") : "None linked";
}

function campaignNames(indicator: Indicator, campaigns: Campaign[]): string {
  const names = indicator.campaignIds
    .map((id) => campaigns.find((c) => c.id === id)?.name)
    .filter(Boolean);
  return names.length > 0 ? names.join(", ") : "None linked";
}

export function buildIndicatorProfileRows(input: {
  indicator: Indicator;
  verdict: Verdict;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  evidenceCount?: number;
  reportSensitivity?: Sensitivity;
}): IndicatorReportProfileRow[] {
  const { indicator, verdict, threatGroups, campaigns, evidenceCount, reportSensitivity } = input;
  const tlp = reportSensitivity ?? indicator.sensitivity;
  const bucket = bucketLabel(bucketFromScore(verdict.score));
  const scoreRange = `${Math.round(verdict.uncertaintyLow)}–${Math.round(verdict.uncertaintyHigh)}`;

  const rows: IndicatorReportProfileRow[] = [
    { label: "Indicator value", value: indicator.value },
    { label: "Type", value: humanIndicatorType(indicator.type) },
    { label: "Record state", value: indicator.state },
    { label: REPORT_TLP_ROW_LABEL, value: tlp },
    { label: "Suspected activity", value: humanActivityClass(indicator.activityClass) },
    {
      label: "Verdict",
      value: `${bucket} · ${Math.round(verdict.score)}/${SCORE_MAX} (range ${scoreRange})`,
    },
    {
      label: "Evidence claims",
      value: String(evidenceCount ?? 0),
    },
    { label: "Threat actors", value: threatActorNames(indicator, threatGroups) },
    { label: "Campaigns", value: campaignNames(indicator, campaigns) },
    {
      label: "MITRE techniques",
      value:
        indicator.mitreTechniques && indicator.mitreTechniques.length > 0
          ? indicator.mitreTechniques.join(", ")
          : "None linked",
    },
    {
      label: "Tags",
      value: indicator.tags.length > 0 ? indicator.tags.join(", ") : "None",
    },
    {
      label: "Internal observation",
      value: indicator.internalObservation
        ? `Yes${indicator.internalObservationCount ? ` · ${indicator.internalObservationCount} encounters` : ""}`
        : "No",
    },
    {
      label: "Mass scanner",
      value: indicator.isMassScanner ? "Yes — relevance may differ from maliciousness" : "No",
    },
    { label: "Submitted to platform", value: formatReportTimestamp(indicator.createdAt) },
  ];

  if (indicator.expiresAt) {
    rows.push({ label: "Expires", value: formatReportTimestamp(indicator.expiresAt) });
  }

  return rows;
}

export function buildAssessmentBullets(input: {
  intelProfile: IndicatorIntelProfile;
  indicator: Indicator;
}): string[] {
  const bullets: string[] = [];
  const seen = new Set<string>();

  const add = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    bullets.push(trimmed);
  };

  for (const line of input.intelProfile.assessment.reasoning.slice(0, 4)) {
    add(line);
  }
  for (const line of input.intelProfile.unifiedBullets.slice(0, 3)) {
    add(line);
  }
  for (const line of input.intelProfile.external.bullets.slice(0, 2)) {
    add(line);
  }

  if (input.indicator.isMassScanner) {
    add(
      "Internet-wide scan noise — treat environmental relevance separately from global maliciousness."
    );
  }

  return bullets.slice(0, 6);
}

export function buildMaliciousnessParagraph(input: {
  indicator: Indicator;
  verdict: Verdict;
  intelProfile: IndicatorIntelProfile;
  threatGroups: ThreatGroup[];
  campaigns: Campaign[];
  reportSensitivity?: Sensitivity;
}): string {
  const { indicator, verdict, intelProfile, threatGroups, campaigns, reportSensitivity } = input;
  const typeLabel = humanIndicatorType(indicator.type);
  const bucket = bucketLabel(bucketFromScore(verdict.score));
  const activity = humanActivityClass(indicator.activityClass);
  const actors = threatActorNames(indicator, threatGroups);
  const camps = campaignNames(indicator, campaigns);
  const tlp = reportSensitivity ?? indicator.sensitivity;

  const opening = `This ${indicator.state} ${typeLabel} (${indicator.value}) is tracked as ${activity} at ${tlp}. The platform assesses it as ${bucket} maliciousness with a score of ${Math.round(verdict.score)}/${SCORE_MAX} (uncertainty range ${Math.round(verdict.uncertaintyLow)}–${Math.round(verdict.uncertaintyHigh)}).`;

  const context = indicatorDescription(indicator, threatGroups, campaigns);

  const assessmentParts: string[] = [];
  if (intelProfile.assessment.headline) {
    assessmentParts.push(intelProfile.assessment.headline.trim());
  }
  if (intelProfile.assessment.summary && intelProfile.assessment.summary !== context) {
    assessmentParts.push(intelProfile.assessment.summary.trim());
  }
  if (intelProfile.assessment.verdictLine) {
    assessmentParts.push(intelProfile.assessment.verdictLine.trim());
  }

  const attribution: string[] = [];
  if (actors !== "None linked") {
    attribution.push(`Threat actor attribution: ${actors}.`);
  }
  if (camps !== "None linked") {
    attribution.push(`Campaign linkage: ${camps}.`);
  }
  if (indicator.mitreTechniques && indicator.mitreTechniques.length > 0) {
    attribution.push(`MITRE techniques: ${indicator.mitreTechniques.join(", ")}.`);
  }

  const parts = [opening, context, ...assessmentParts, ...attribution].filter(Boolean);

  if (indicator.isMassScanner) {
    parts.push(
      "This indicator is classified as internet-wide scan noise; weigh relevance in your environment separately from vendor maliciousness signals."
    );
  }

  if (parts.length === 0) {
    return "Insufficient platform evidence to assess maliciousness for this indicator.";
  }

  return parts.join(" ");
}

export function buildEnvironmentParagraph(input: {
  environmentSeen: IndicatorEnvironmentSeen;
  environmentScopeHubView: boolean;
  sourceObservationRollup: SourceObservationRow[];
  internalObsTotal: number;
}): string {
  const scope = environmentSeenScopeLabel(input.environmentScopeHubView);
  const envSources = environmentSourceRows(input.sourceObservationRollup);

  if (!input.environmentSeen.inEnvironment) {
    return `${scope}, this indicator has not been observed in internal SIEM, EDR, or connector telemetry.`;
  }

  const parts: string[] = [`${scope}, this indicator has been observed in your environment`];

  if (envSources.length > 0) {
    parts.push(
      `across ${envSources.length} internal source${envSources.length === 1 ? "" : "s"}`
    );
  }
  if (input.internalObsTotal > 0) {
    parts.push(
      `with ${input.internalObsTotal} total internal observation${input.internalObsTotal === 1 ? "" : "s"}`
    );
  }

  const range = formatEnvironmentSeenRange(input.environmentSeen);
  if (range) {
    parts.push(`(activity window: ${range})`);
  }

  return `${parts.join(" ")}.`;
}

export function buildIndicatorReportTableRows(input: {
  indicator: Indicator;
  sourceObservationRollup: SourceObservationRow[];
}): IndicatorReportTableRow[] {
  const typeLabel = humanIndicatorType(input.indicator.type);
  const envSources = environmentSourceRows(input.sourceObservationRollup);

  if (envSources.length === 0) {
    return [
      {
        indicator: input.indicator.value,
        type: typeLabel,
        source: "Not observed in environment",
        firstObserved: "—",
        lastObserved: "—",
      },
    ];
  }

  return envSources.map((row) => ({
    indicator: input.indicator.value,
    type: typeLabel,
    source: row.integrationLabel ?? row.sourceName,
    firstObserved: formatReportTimestamp(row.firstObservedAt),
    lastObserved: formatReportTimestamp(row.lastObservedAt),
  }));
}

export function buildIndicatorReport(input: BuildIndicatorReportInput): IndicatorReport {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const reportSensitivity = input.reportSensitivity ?? input.indicator.sensitivity;
  const bucket = bucketLabel(bucketFromScore(input.verdict.score));
  const headline =
    input.intelProfile.assessment.headline.trim() ||
    `${bucket} ${humanIndicatorType(input.indicator.type)} assessment`;
  return {
    title: `Indicator report · ${input.indicator.value}`,
    generatedAt,
    reportSensitivity,
    headline,
    indicatorValue: input.indicator.value,
    indicatorType: input.indicator.type,
    verdict: {
      score: Math.round(input.verdict.score),
      severityLabel: bucket,
      uncertaintyLow: Math.round(input.verdict.uncertaintyLow),
      uncertaintyHigh: Math.round(input.verdict.uncertaintyHigh),
      confidence: Math.round((input.verdict.completeness ?? 0) * 100),
    },
    mitreTechniques: input.indicator.mitreTechniques ?? [],
    profileRows: buildIndicatorProfileRows({
      indicator: input.indicator,
      verdict: input.verdict,
      threatGroups: input.threatGroups,
      campaigns: input.campaigns,
      evidenceCount: input.evidenceCount,
      reportSensitivity,
    }),
    maliciousnessParagraph: buildMaliciousnessParagraph({
      indicator: input.indicator,
      verdict: input.verdict,
      intelProfile: input.intelProfile,
      threatGroups: input.threatGroups,
      campaigns: input.campaigns,
      reportSensitivity,
    }),
    assessmentBullets: buildAssessmentBullets({
      intelProfile: input.intelProfile,
      indicator: input.indicator,
    }),
    environmentParagraph: buildEnvironmentParagraph({
      environmentSeen: input.environmentSeen,
      environmentScopeHubView: input.environmentScopeHubView,
      sourceObservationRollup: input.sourceObservationRollup,
      internalObsTotal: input.internalObsTotal,
    }),
    tableRows: buildIndicatorReportTableRows({
      indicator: input.indicator,
      sourceObservationRollup: input.sourceObservationRollup,
    }),
    engineVersion: input.verdict.modelVersion,
    analystName: input.analystName,
    reviewerName: input.reviewerName,
    reviewerAttestedAt: input.reviewerAttestedAt,
    rationaleLines: input.verdict.decomposition
      .slice()
      .sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution))
      .slice(0, 8)
      .map((factor) => {
        const sign = factor.contribution >= 0 ? "+" : "−";
        return `${factor.claimType}: ${sign}${Math.abs(factor.contribution).toFixed(1)} · ${factor.explanation}`;
      }),
  };
}

export function reportSensitivityFromReport(report: IndicatorReport): Sensitivity | undefined {
  if (report.reportSensitivity) return report.reportSensitivity;
  const row = report.profileRows?.find(
    (r) => r.label === REPORT_TLP_ROW_LABEL || r.label === "Sensitivity"
  );
  return row?.value as Sensitivity | undefined;
}

/** Apply a different TLP marking to an existing report (preview / export). */
export function withReportSensitivity(
  report: IndicatorReport,
  sensitivity: Sensitivity
): IndicatorReport {
  const previous = reportSensitivityFromReport(report);
  if (previous === sensitivity && report.reportSensitivity === sensitivity) {
    return report;
  }

  const profileRows = (report.profileRows ?? []).map((row) => {
    if (row.label === REPORT_TLP_ROW_LABEL || row.label === "Sensitivity") {
      return { label: REPORT_TLP_ROW_LABEL, value: sensitivity };
    }
    return row;
  });

  let maliciousnessParagraph = report.maliciousnessParagraph;
  if (previous && previous !== sensitivity && maliciousnessParagraph.includes(previous)) {
    maliciousnessParagraph = maliciousnessParagraph.replaceAll(previous, sensitivity);
  }

  return {
    ...report,
    reportSensitivity: sensitivity,
    profileRows,
    maliciousnessParagraph,
  };
}

function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function reportBodyHtml(report: IndicatorReport): string {
  const profileRows = report.profileRows
    .map(
      (row) => `
    <tr>
      <th scope="row">${escapeHtml(row.label)}</th>
      <td>${escapeHtml(row.value)}</td>
    </tr>`
    )
    .join("");

  const bullets = report.assessmentBullets
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");

  const tableBody = report.tableRows
    .map(
      (row) => `
    <tr>
      <td class="mono">${escapeHtml(row.indicator)}</td>
      <td>${escapeHtml(row.type)}</td>
      <td>${escapeHtml(row.source)}</td>
      <td>${escapeHtml(row.firstObserved)}</td>
      <td>${escapeHtml(row.lastObserved)}</td>
    </tr>`
    )
    .join("");

  const tlp = reportSensitivityFromReport(report) ?? "";
  const kindLabel =
    (report.audience && REPORT_AUDIENCE_LABEL[report.audience]) ||
    "Indicator assessment report";

  const briefBullets = (report.briefBullets ?? [])
    .map((b) => `<li>${escapeHtml(b)}</li>`)
    .join("");
  const briefSection =
    report.briefSummary || briefBullets
      ? `
  <h2>Intel brief</h2>
  ${report.briefSummary ? `<p>${escapeHtml(report.briefSummary)}</p>` : ""}
  ${briefBullets ? `<ul class="findings">${briefBullets}</ul>` : ""}`
      : "";

  const profileSection = profileRows
    ? `
  <h2>Indicator profile</h2>
  <table class="profile">
    <tbody>${profileRows}</tbody>
  </table>`
    : "";

  const assessmentSection =
    report.maliciousnessParagraph.trim() || bullets
      ? `
  <h2>Maliciousness assessment</h2>
  ${
    report.maliciousnessParagraph.trim()
      ? `<p>${escapeHtml(report.maliciousnessParagraph)}</p>`
      : ""
  }
  ${bullets ? `<ul class="findings">${bullets}</ul>` : ""}`
      : "";

  const rationaleSection =
    report.rationaleLines && report.rationaleLines.length > 0
      ? `<h2>Per-evidence rationale</h2><ul class="findings">${report.rationaleLines
          .map((line) => `<li>${escapeHtml(line)}</li>`)
          .join("")}</ul>`
      : "";

  const environmentSection = report.environmentParagraph.trim()
    ? `
  <h2>Environment relationship</h2>
  <p>${escapeHtml(report.environmentParagraph)}</p>`
    : "";

  const observationsSection = tableBody
    ? `
  <h2>Environment observations</h2>
  <table class="observations">
    <thead>
      <tr>
        <th>Indicator</th>
        <th>Type</th>
        <th>Source in environment</th>
        <th>First observed</th>
        <th>Last observed</th>
      </tr>
    </thead>
    <tbody>${tableBody}</tbody>
  </table>`
    : "";

  return `
  <div class="brand-header" style="display:flex;align-items:center;gap:0.65rem;margin-bottom:1.25rem;">
    <img src="${escapeHtml(BRAND_APP_URL.replace(/\/$/, ""))}/brand/globe-mark.png" alt="" width="40" height="40" style="width:40px;height:40px;" />
    <div>
      <div style="font-size:1rem;font-weight:600;letter-spacing:0.04em;">${escapeHtml(BRAND_WORDMARK)}</div>
      <div class="meta" style="margin:0;">${escapeHtml(kindLabel)}</div>
    </div>
  </div>
  ${tlp ? `<div class="tlp-banner">${escapeHtml(tlp)}</div>` : ""}
  <h1>${escapeHtml(report.indicatorValue?.trim() || report.title)}</h1>
  <div class="meta">Generated ${escapeHtml(formatReportTimestamp(report.generatedAt))}${
    report.engineVersion ? ` · engine ${escapeHtml(report.engineVersion)}` : ""
  }</div>
  ${
    report.analystName || report.reviewerName
      ? `<div class="meta">${[
          report.analystName ? `Analyst: ${escapeHtml(report.analystName)}` : null,
          report.reviewerName
            ? `Reviewer: ${escapeHtml(report.reviewerName)}${
                report.reviewerAttestedAt
                  ? ` (attested ${escapeHtml(formatReportTimestamp(report.reviewerAttestedAt))})`
                  : ""
              }`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}</div>`
      : ""
  }

  <div class="key-finding">
    <div class="key-finding-label">Key finding</div>
    <div class="key-finding-text">${escapeHtml(report.headline)}</div>
  </div>
  ${briefSection}
  ${profileSection}
  ${assessmentSection}
  ${rationaleSection}
  ${environmentSection}
  ${observationsSection}`;
}

const REPORT_STYLES = `
    :root { color-scheme: light; }
    body {
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #1a1d24;
      line-height: 1.55;
      max-width: 52rem;
      margin: 2rem auto;
      padding: 0 1.5rem 3rem;
    }
    h1 {
      font-size: 1.35rem;
      font-weight: 600;
      margin: 0 0 0.25rem;
      word-break: break-all;
    }
    .meta {
      font-size: 0.85rem;
      color: #5c6478;
      margin-bottom: 1.5rem;
    }
    .tlp-banner {
      display: inline-block;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.8rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #1a1d24;
      background: #fef3c7;
      border: 1px solid #f59e0b;
      border-radius: 4px;
      padding: 0.35rem 0.65rem;
      margin-bottom: 1rem;
    }
    .key-finding {
      border-left: 4px solid #4f46e5;
      background: #f5f3ff;
      padding: 0.85rem 1rem;
      margin-bottom: 1.75rem;
      border-radius: 0 6px 6px 0;
    }
    .key-finding-label {
      font-size: 0.7rem;
      font-weight: 600;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #5c6478;
      margin-bottom: 0.35rem;
    }
    .key-finding-text {
      font-size: 1rem;
      font-weight: 600;
      color: #1a1d24;
    }
    h2 {
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #5c6478;
      margin: 1.75rem 0 0.5rem;
    }
    p { margin: 0 0 1rem; font-size: 0.95rem; }
    ul.findings {
      margin: 0 0 1rem 1.1rem;
      padding: 0;
      font-size: 0.92rem;
    }
    ul.findings li { margin-bottom: 0.35rem; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.875rem;
      margin-top: 0.5rem;
    }
    table.profile th {
      width: 34%;
      font-weight: 600;
      text-align: left;
      background: #f8f9fb;
    }
    th, td {
      border: 1px solid #d4d8e0;
      padding: 0.55rem 0.65rem;
      text-align: left;
      vertical-align: top;
    }
    table.observations th {
      background: #f4f5f8;
      font-weight: 600;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.85rem; }
    @media print {
      body { margin: 0; max-width: none; }
      .key-finding { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }`;

export function indicatorReportHtml(report: IndicatorReport): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <style>${REPORT_STYLES}</style>
</head>
<body>
${reportBodyHtml(report)}
</body>
</html>`;
}

/** Word-compatible HTML — opens in Microsoft Word and Google Docs. */
export function indicatorReportDoc(report: IndicatorReport): string {
  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(report.title)}</title>
  <!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View></w:WordDocument></xml><![endif]-->
  <style>${REPORT_STYLES}</style>
</head>
<body>
${reportBodyHtml(report)}
</body>
</html>`;
}

export function indicatorReportFilename(
  report: IndicatorReport,
  extension: "doc" | "html" | "pdf" | "md"
): string {
  const valueSlug = (
    report.indicatorValue?.trim() ||
    report.title
      .replace(/^Executive brief · /, "")
      .replace(/^Technical assessment · /, "")
      .replace(/^Indicator report · /, "")
  )
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const date = report.generatedAt.slice(0, 10);
  const audienceSlug = report.audience
    ? `${reportAudienceFilenameSlug(report.audience)}-`
    : "";
  return `indicator-report-${audienceSlug}${valueSlug || "ioc"}-${date}.${extension}`;
}

/** Plain Markdown — ticket notes, Confluence, or print-to-PDF from an editor. */
export function indicatorReportMarkdown(report: IndicatorReport): string {
  const kindLabel =
    (report.audience && REPORT_AUDIENCE_LABEL[report.audience]) ||
    "Indicator assessment report";
  const tlp = reportSensitivityFromReport(report);
  const lines: string[] = [
    `# ${report.indicatorValue?.trim() || report.title}`,
    "",
    `_${kindLabel}_ · Generated ${formatReportTimestamp(report.generatedAt)}${
      report.engineVersion ? ` · engine ${report.engineVersion}` : ""
    }`,
  ];
  if (tlp) lines.push("", `**${tlp}**`);
  lines.push("", "## Key finding", "", report.headline || "Assessment pending");

  if (report.briefSummary?.trim() || (report.briefBullets?.length ?? 0) > 0) {
    lines.push("", "## Intel brief");
    if (report.briefSummary?.trim()) lines.push("", report.briefSummary.trim());
    for (const bullet of report.briefBullets ?? []) lines.push(`- ${bullet}`);
  }

  if (report.profileRows.length > 0) {
    lines.push("", "## Indicator profile", "");
    for (const row of report.profileRows) {
      lines.push(`- **${row.label}:** ${row.value}`);
    }
  }

  if (report.maliciousnessParagraph.trim() || report.assessmentBullets.length > 0) {
    lines.push("", "## Maliciousness assessment");
    if (report.maliciousnessParagraph.trim()) {
      lines.push("", report.maliciousnessParagraph.trim());
    }
    for (const bullet of report.assessmentBullets) lines.push(`- ${bullet}`);
  }

  if (report.rationaleLines && report.rationaleLines.length > 0) {
    lines.push("", "## Per-evidence rationale");
    for (const line of report.rationaleLines) lines.push(`- ${line}`);
  }

  if ((report.mitreTechniques?.length ?? 0) > 0) {
    lines.push("", "## ATT&CK techniques", "", report.mitreTechniques!.join(", "));
  }

  if (report.environmentParagraph.trim()) {
    lines.push("", "## Environment relationship", "", report.environmentParagraph.trim());
  }

  if (report.tableRows.length > 0) {
    lines.push(
      "",
      "## Environment observations",
      "",
      "| Indicator | Type | Source | First observed | Last observed |",
      "| --- | --- | --- | --- | --- |"
    );
    for (const row of report.tableRows) {
      lines.push(
        `| ${row.indicator} | ${row.type} | ${row.source} | ${row.firstObserved} | ${row.lastObserved} |`
      );
    }
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Opens the print dialog for a report — user chooses "Save as PDF". Renders into
 * a hidden same-origin iframe rather than `window.open`, because browsers block
 * top-level navigation to `blob:`/`data:` URLs and can misroute the raw URL to a
 * search engine when the popup is blocked.
 */
export function openIndicatorReportPdf(report: IndicatorReport): void {
  if (typeof document === "undefined") return;
  const html = indicatorReportHtml(report);

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => iframe.remove(), 1000);
  };

  iframe.addEventListener("load", () => {
    const frameWindow = iframe.contentWindow;
    if (!frameWindow) {
      cleanup();
      return;
    }
    frameWindow.addEventListener("afterprint", cleanup);
    frameWindow.focus();
    frameWindow.print();
    // Safety net: some browsers never fire afterprint.
    window.setTimeout(cleanup, 60_000);
  });

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
}
