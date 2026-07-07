import { dateStampedFilename, downloadFile, toCSV, type ExportColumn } from "@/lib/export";
import type { IdeBulkLookupRow } from "./bulk-lookup";

const BULK_EXPORT_COLUMNS: ExportColumn<IdeBulkLookupRow>[] = [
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

export function exportBulkLookupCsv(rows: IdeBulkLookupRow[]): void {
  const completeRows = rows.filter((row) => !row.pending);
  const filename = dateStampedFilename("lookup-bulk", "csv");
  downloadFile(filename, toCSV(completeRows, BULK_EXPORT_COLUMNS), "text/csv;charset=utf-8");
}
