import type { ActivityClass, IndicatorType } from "@/lib/types";
import type { LookupSessionWithVerdict } from "./lookup-repository";

export interface IdeBulkLookupRow {
  line: number;
  value: string;
  sessionId?: string;
  error?: string;
  indicatorType?: IndicatorType;
  normalizedValue?: string;
  verdictChip?: NonNullable<LookupSessionWithVerdict["verdictChip"]>;
  inferredActivityClass?: ActivityClass | null;
  headline?: string;
  /** Full enriched session — powers inline detail without opening another tab. */
  session?: LookupSessionWithVerdict;
}

export type IdeBulkLookupFilter = "all" | "success" | "failed";
export type IdeBulkLookupSort = "line" | "score" | "value";

export function summarizeBulkLookupRows(rows: IdeBulkLookupRow[]) {
  const succeeded = rows.filter((row) => row.sessionId && !row.error).length;
  const failed = rows.length - succeeded;
  return { total: rows.length, succeeded, failed };
}

export function filterBulkLookupRows(
  rows: IdeBulkLookupRow[],
  filter: IdeBulkLookupFilter
): IdeBulkLookupRow[] {
  if (filter === "all") return rows;
  if (filter === "success") return rows.filter((row) => row.sessionId && !row.error);
  return rows.filter((row) => row.error || !row.sessionId);
}

export function sortBulkLookupRows(
  rows: IdeBulkLookupRow[],
  sort: IdeBulkLookupSort
): IdeBulkLookupRow[] {
  const copy = [...rows];
  if (sort === "line") {
    copy.sort((a, b) => a.line - b.line);
    return copy;
  }
  if (sort === "value") {
    copy.sort((a, b) =>
      (a.normalizedValue ?? a.value).localeCompare(b.normalizedValue ?? b.value)
    );
    return copy;
  }
  copy.sort((a, b) => {
    const aFailed = a.error || !a.sessionId;
    const bFailed = b.error || !b.sessionId;
    if (aFailed !== bFailed) return aFailed ? 1 : -1;
    const aScore = a.verdictChip?.score ?? -1;
    const bScore = b.verdictChip?.score ?? -1;
    if (bScore !== aScore) return bScore - aScore;
    return a.line - b.line;
  });
  return copy;
}

export function firstBulkLookupRowWithSession(rows: IdeBulkLookupRow[]): IdeBulkLookupRow | null {
  return rows.find((row) => row.session && !row.error) ?? null;
}

export function bulkLookupRowFromSession(
  line: number,
  rawValue: string,
  session: LookupSessionWithVerdict
): IdeBulkLookupRow {
  return {
    line,
    value: rawValue,
    sessionId: session.id,
    session,
    indicatorType: session.indicatorType,
    normalizedValue: session.normalizedValue,
    verdictChip: session.verdictChip ?? undefined,
    inferredActivityClass: session.inferredActivityClass,
    headline: session.intelProfile?.assessment.headline,
  };
}

export function bulkLookupRowFromError(line: number, rawValue: string, error: string): IdeBulkLookupRow {
  return {
    line,
    value: rawValue,
    error,
  };
}
