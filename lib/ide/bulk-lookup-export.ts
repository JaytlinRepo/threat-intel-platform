import { dateStampedFilename, downloadFile, toCSV, type ExportColumn } from "@/lib/export";
import {
  buildLookupExport,
  formatLookupExport,
  lookupExportToStix,
  type LookupExportFormat,
} from "@/lib/ide/lookup-export";
import type { IdeBulkLookupRow } from "./bulk-lookup";
import type { LookupSessionWithVerdict } from "./lookup-repository";

type BulkExportRow = IdeBulkLookupRow & { rank: number };

const BULK_EXPORT_COLUMNS: ExportColumn<BulkExportRow>[] = [
  { key: "rank", label: "Rank", value: (row) => row.rank },
  { key: "line", label: "Line", value: (row) => row.line },
  {
    key: "indicatorType",
    label: "Type",
    value: (row) => row.indicatorType?.replace(/_/g, " ") ?? "",
  },
  {
    key: "value",
    label: "Indicator",
    value: (row) => row.normalizedValue ?? row.value,
  },
  {
    key: "score",
    label: "Threat score",
    value: (row) =>
      row.verdictChip ? Math.round(row.verdictChip.score) : row.error ? "error" : "",
  },
  {
    key: "severity",
    label: "Severity",
    value: (row) => row.verdictChip?.severity ?? "",
  },
  {
    key: "activity",
    label: "Activity class",
    value: (row) => row.inferredActivityClass?.replace(/_/g, " ") ?? "",
  },
  { key: "headline", label: "Assessment", value: (row) => row.headline ?? "" },
  { key: "error", label: "Error", value: (row) => row.error ?? "" },
  { key: "sessionId", label: "Session ID", value: (row) => row.sessionId ?? "" },
];

function withRanks(rows: IdeBulkLookupRow[]): BulkExportRow[] {
  return rows
    .filter((row) => !row.pending)
    .map((row, index) => ({ ...row, rank: index + 1 }));
}

/** Pure CSV body for bulk triage — usable from MCP and the web download path. */
export function formatBulkLookupCsv(rows: IdeBulkLookupRow[]): string {
  return toCSV(withRanks(rows), BULK_EXPORT_COLUMNS);
}

export function exportBulkLookupCsv(rows: IdeBulkLookupRow[]): void {
  const filename = dateStampedFilename("lookup-bulk", "csv");
  downloadFile(filename, formatBulkLookupCsv(rows), "text/csv;charset=utf-8");
}

export function formatBulkLookupMarkdown(rows: IdeBulkLookupRow[]): string {
  const ranked = withRanks(rows);
  const lines: string[] = [
    "## Bulk Lookup triage",
    "",
    `| Rank | Score | Severity | Type | Indicator | Assessment |`,
    `| --- | --- | --- | --- | --- | --- |`,
  ];
  for (const row of ranked) {
    const score = row.verdictChip
      ? String(Math.round(row.verdictChip.score))
      : row.error
        ? "error"
        : "—";
    const severity = row.verdictChip?.severity ?? "—";
    const type = row.indicatorType?.replace(/_/g, " ") ?? "—";
    const value = (row.normalizedValue ?? row.value).replace(/\|/g, "\\|");
    const assessment = (row.headline ?? row.error ?? "—")
      .replace(/\|/g, "\\|")
      .replace(/\r?\n/g, " ");
    lines.push(
      `| ${row.rank} | ${score} | ${severity} | ${type} | ${value} | ${assessment} |`
    );
  }
  lines.push("");
  return lines.join("\n");
}

export function formatBulkLookupStix(
  rows: IdeBulkLookupRow[],
  newId: () => string = () => crypto.randomUUID()
): string {
  const objects: Record<string, unknown>[] = [];
  const generatedAt = new Date().toISOString();

  for (const row of rows) {
    if (!row.session || row.error) continue;
    const data = buildLookupExport({
      value: row.session.normalizedValue,
      indicatorType: row.session.indicatorType,
      verdictChip: row.session.verdictChip ?? null,
      evidence: row.session.verdictEvidence ?? [],
      sources: row.session.verdictSources ?? [],
      generatedAt,
    });
    const single = JSON.parse(lookupExportToStix(data, newId)) as {
      objects?: Record<string, unknown>[];
    };
    for (const obj of single.objects ?? []) {
      if (obj.type === "indicator") objects.push(obj);
    }
  }

  return JSON.stringify(
    {
      type: "bundle",
      id: `bundle--${newId()}`,
      objects,
    },
    null,
    2
  );
}

export function formatBulkLookupExport(
  rows: IdeBulkLookupRow[],
  format: LookupExportFormat
): string {
  switch (format) {
    case "csv":
      return formatBulkLookupCsv(rows);
    case "markdown":
      return formatBulkLookupMarkdown(rows);
    case "stix":
      return formatBulkLookupStix(rows);
  }
}

export function sessionToLookupExportFormat(
  session: LookupSessionWithVerdict,
  format: LookupExportFormat
): string {
  const data = buildLookupExport({
    value: session.normalizedValue,
    indicatorType: session.indicatorType,
    verdictChip: session.verdictChip ?? null,
    evidence: session.verdictEvidence ?? [],
    sources: session.verdictSources ?? [],
  });
  return formatLookupExport(data, format);
}
