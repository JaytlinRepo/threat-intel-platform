// Export utilities — convert result sets to analyst-portable formats. The doc
// §11.2 calls out STIX 2.1 / CSV / Parquet for bulk export; this implements
// the CSV path plus an Excel-compatible HTML-table format so analysts can
// open results in either Numbers, Excel, or Sheets without a backend round trip.
//
// We deliberately avoid adding a heavyweight Excel library (xlsx is ~600KB)
// for the prototype. Real .xlsx generation would happen server-side in
// production where the bundle cost doesn't apply.

import type {
  Evidence,
  Indicator,
  IndicatorCveLink,
  Source,
  ThreatGroup,
  Vulnerability,
} from "./types";
import { computeIndicatorVerdict } from "./indicator-verdict";
import { indicatorCountryFromEvidence } from "./indicator-traits";
import { filterIndicatorRelatedVulnerabilities, linksForVulnerability } from "./vulnerabilities/grounding";
import { buildVulnerabilityExportRow } from "./vulnerabilities/cve-indicator-signals";

// ─────────────────────────────────────────────────────────────────────────────
// Generic CSV/Excel serializers

export interface ExportColumn<Row> {
  key: string;
  /** Header label shown in the file. */
  label: string;
  /** Cell extractor — return a string, number, or null. */
  value: (row: Row) => string | number | null | undefined;
}

/** Build a CSV string. UTF-8 BOM prepended so Excel opens it correctly. */
export function toCSV<Row>(rows: Row[], columns: ExportColumn<Row>[]): string {
  const lines: string[] = [];
  lines.push(columns.map((c) => csvEscape(c.label)).join(","));
  for (const r of rows) {
    lines.push(columns.map((c) => csvEscape(c.value(r))).join(","));
  }
  // UTF-8 BOM — Excel's "open as UTF-8" without it mangles non-ASCII.
  return "﻿" + lines.join("\r\n");
}

function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Build an Excel-compatible HTML table. Excel / Numbers / Sheets all open
 * files served as application/vnd.ms-excel with an .xls extension when they
 * contain a valid HTML table — including merged cells, number formatting,
 * and bold headers. Not a true .xlsx but functionally equivalent for analyst
 * workflow.
 */
export function toExcelHTML<Row>(
  rows: Row[],
  columns: ExportColumn<Row>[],
  sheetName: string
): string {
  const headerRow = `<tr>${columns
    .map(
      (c) =>
        `<th style="background:#1f2330;color:#fff;font-weight:600;text-align:left;padding:6px 10px;border:1px solid #444;">${escapeHTML(
          c.label
        )}</th>`
    )
    .join("")}</tr>`;
  const bodyRows = rows
    .map(
      (r) =>
        `<tr>${columns
          .map((c) => {
            const v = c.value(r);
            const isNum = typeof v === "number";
            return `<td style="padding:6px 10px;border:1px solid #ccc;font-family:ui-monospace,Menlo,monospace;${
              isNum ? "mso-number-format:'0';text-align:right;" : ""
            }">${escapeHTML(v ?? "")}</td>`;
          })
          .join("")}</tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>${escapeHTML(sheetName)}</x:Name>
        <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
      </x:ExcelWorksheet>
    </x:ExcelWorksheets>
  </x:ExcelWorkbook>
</xml>
<![endif]-->
</head>
<body>
<table border="1" cellspacing="0" cellpadding="0">
<thead>${headerRow}</thead>
<tbody>${bodyRows}</tbody>
</table>
</body>
</html>`;
}

function escapeHTML(v: unknown): string {
  if (v === null || v === undefined) return "";
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Trigger a browser download for the given contents. Client-side only. */
export function downloadFile(filename: string, contents: string, mime: string): void {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Defer revoke so Safari has time to finish the download
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Stamp a filename with an ISO date so multiple exports don't collide. */
export function dateStampedFilename(stem: string, extension: string): string {
  const now = new Date();
  const d = now.toISOString().slice(0, 10);
  const t = now.toISOString().slice(11, 16).replace(":", "");
  return `${stem}-${d}-${t}.${extension}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Domain-specific column set for indicator result rows

export function indicatorColumns(
  evidence: Evidence[],
  sources: Record<string, Source>,
  threatGroups: ThreatGroup[]
): ExportColumn<Indicator>[] {
  const evidenceByIndicator = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    const arr = evidenceByIndicator.get(ev.subjectId) ?? [];
    arr.push(ev);
    evidenceByIndicator.set(ev.subjectId, arr);
  }
  const tgById = new Map(threatGroups.map((g) => [g.id, g]));

  return [
    { key: "id", label: "ID", value: (i) => i.id },
    { key: "value", label: "Indicator", value: (i) => i.value },
    { key: "type", label: "Type", value: (i) => i.type },
    {
      key: "country",
      label: "Country",
      value: (i) => indicatorCountryFromEvidence(i, evidenceByIndicator.get(i.id) ?? [])?.label ?? "",
    },
    { key: "activity", label: "Activity", value: (i) => i.activityClass },
    {
      key: "score",
      label: "Verdict score",
      value: (i) => {
        const ev = evidenceByIndicator.get(i.id) ?? [];
        const v = computeIndicatorVerdict(i, ev, sources);
        return Math.round(v.score);
      },
    },
    {
      key: "score_low",
      label: "Score · low",
      value: (i) => {
        const ev = evidenceByIndicator.get(i.id) ?? [];
        const v = computeIndicatorVerdict(i, ev, sources);
        return Math.round(v.uncertaintyLow);
      },
    },
    {
      key: "score_high",
      label: "Score · high",
      value: (i) => {
        const ev = evidenceByIndicator.get(i.id) ?? [];
        const v = computeIndicatorVerdict(i, ev, sources);
        return Math.round(v.uncertaintyHigh);
      },
    },
    {
      key: "completeness",
      label: "Completeness · %",
      value: (i) => {
        const ev = evidenceByIndicator.get(i.id) ?? [];
        const v = computeIndicatorVerdict(i, ev, sources);
        return Math.round(v.completeness * 100);
      },
    },
    {
      key: "internal",
      label: "Internal observation",
      value: (i) => (i.internalObservation ? "yes" : "no"),
    },
    {
      key: "internal_count",
      label: "Internal hits",
      value: (i) => i.internalObservationCount ?? 0,
    },
    { key: "mass_scanner", label: "Mass scanner", value: (i) => (i.isMassScanner ? "yes" : "no") },
    {
      key: "threat_groups",
      label: "Threat actors",
      value: (i) => i.threatGroupIds.map((id) => tgById.get(id)?.canonicalName ?? id).join("; "),
    },
    {
      key: "campaigns",
      label: "Campaigns",
      value: (i) => i.campaignIds.join("; "),
    },
    { key: "tags", label: "Tags", value: (i) => i.tags.join("; ") },
    { key: "created_at", label: "Created at", value: (i) => i.createdAt },
    { key: "expires_at", label: "Expires at", value: (i) => i.expiresAt ?? "" },
  ];
}

export interface VulnerabilityExportRow {
  cveId: string;
  decisionSummary: string;
  kev: string;
  relationship: string;
  linkedIndicator: string;
  trackedAt: string;
}

export function vulnerabilityExportRows(input: {
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
  evidence: Evidence[];
  indicators: Indicator[];
}): VulnerabilityExportRow[] {
  const linked = filterIndicatorRelatedVulnerabilities(
    input.vulnerabilities,
    input.indicatorCveLinks
  );
  return linked.map((vulnerability) => {
    const links = linksForVulnerability(input.indicatorCveLinks, vulnerability);
    const indicatorId = vulnerability.relatedIndicatorIds[0];
    const indicator = indicatorId
      ? input.indicators.find((i) => i.id === indicatorId)
      : undefined;
    return buildVulnerabilityExportRow({
      vulnerability,
      links,
      evidence: input.evidence,
      primaryIndicatorLabel: indicator ? `${indicator.type}: ${indicator.value}` : undefined,
    });
  });
}

export function vulnerabilityExportColumns(): ExportColumn<VulnerabilityExportRow>[] {
  return [
    { key: "cveId", label: "CVE", value: (r) => r.cveId },
    { key: "decisionSummary", label: "Decision summary", value: (r) => r.decisionSummary },
    { key: "kev", label: "KEV priority", value: (r) => r.kev },
    { key: "relationship", label: "IOC relationship", value: (r) => r.relationship },
    { key: "linkedIndicator", label: "Linked indicator", value: (r) => r.linkedIndicator },
    { key: "trackedAt", label: "Tracked at", value: (r) => r.trackedAt },
  ];
}
