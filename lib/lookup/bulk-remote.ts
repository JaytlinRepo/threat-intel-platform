/**
 * Ranked bulk Lookup payload shared by MCP tools and POST /api/lookup/bulk.
 * Results are not stored — session ids are ephemeral and cannot be fetched later.
 */

import {
  performBulkLookup,
  rankBulkLookupForTriage,
} from "@/lib/ide/bulk-lookup-ops";
import { formatBulkLookupExport } from "@/lib/ide/bulk-lookup-export";
import type { LookupExportFormat } from "@/lib/ide/lookup-export";
import type { LookupActor } from "@/lib/ide/lookup-ops";
import {
  summarizeBulkLookupRows,
  type IdeBulkLookupRow,
} from "@/lib/ide/bulk-lookup";

const EXPORT_FORMATS: LookupExportFormat[] = ["markdown", "csv", "stix"];

export function parseLookupExportFormat(value: unknown): LookupExportFormat | null {
  if (typeof value === "string" && EXPORT_FORMATS.includes(value as LookupExportFormat)) {
    return value as LookupExportFormat;
  }
  return null;
}

export function compactBulkLookupRows(rows: IdeBulkLookupRow[]) {
  return rows.map((row, index) => ({
    rank: index + 1,
    line: row.line,
    value: row.normalizedValue ?? row.value,
    type: row.indicatorType ?? null,
    sessionId: row.sessionId ?? null,
    score: row.verdictChip ? Math.round(row.verdictChip.score) : null,
    severity: row.verdictChip?.severity ?? null,
    activityClass: row.inferredActivityClass ?? null,
    headline: row.headline ?? null,
    error: row.error ?? null,
  }));
}

export function buildRemoteBulkLookupResult(
  results: IdeBulkLookupRow[],
  summary: ReturnType<typeof summarizeBulkLookupRows>,
  exportFormat: LookupExportFormat | null
) {
  const ranked = rankBulkLookupForTriage(results);
  return {
    persisted: false as const,
    summary,
    ranked: compactBulkLookupRows(ranked),
    ...(exportFormat
      ? {
          exportFormat,
          export: formatBulkLookupExport(ranked, exportFormat),
        }
      : {}),
  };
}

export async function runRemoteBulkLookup(
  actor: LookupActor,
  values: string[],
  exportFormat: LookupExportFormat | null = null
) {
  const { results, summary } = await performBulkLookup(actor, values);
  return buildRemoteBulkLookupResult(results, summary, exportFormat);
}
