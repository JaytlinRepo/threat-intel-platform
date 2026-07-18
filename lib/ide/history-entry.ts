/**
 * Unified Lookup history rows — indicators, CVEs, and malware families share
 * one sidebar list.
 */

import type { LookupHistoryEntry } from "./lookup-repository";
import type { CveLookupHistoryEntry } from "./cve-lookup-repository";
import type { MalwareLookupHistoryEntry } from "./malware-lookup-repository";

export type IdeIndicatorHistoryEntry = LookupHistoryEntry & {
  kind: "indicator";
};

export type IdeCveHistoryEntry = CveLookupHistoryEntry & {
  kind: "cve";
};

export type IdeMalwareHistoryEntry = MalwareLookupHistoryEntry & {
  kind: "malware";
};

export type IdeHistoryEntry =
  | IdeIndicatorHistoryEntry
  | IdeCveHistoryEntry
  | IdeMalwareHistoryEntry;

/** Canonical display label for a history row (indicator value / CVE id / family). */
export function ideHistoryEntryLabel(entry: IdeHistoryEntry): string {
  if (entry.kind === "cve") return entry.cveId;
  if (entry.kind === "malware") return entry.familyName;
  return entry.normalizedValue || entry.value;
}

export function mergeIdeHistory(
  indicators: LookupHistoryEntry[],
  cves: CveLookupHistoryEntry[],
  malware: MalwareLookupHistoryEntry[] = [],
  limit = 50
): IdeHistoryEntry[] {
  const rows: IdeHistoryEntry[] = [
    ...indicators.map((row) => ({ ...row, kind: "indicator" as const })),
    ...cves.map((row) => ({ ...row, kind: "cve" as const })),
    ...malware.map((row) => ({ ...row, kind: "malware" as const })),
  ];
  rows.sort(
    (left, right) =>
      new Date(right.lastViewedAt).getTime() - new Date(left.lastViewedAt).getTime()
  );
  return rows.slice(0, limit);
}

/** Indicator rows only — for typeahead that expects IOC-shaped history. */
export function indicatorHistoryForSuggest(
  history: IdeHistoryEntry[]
): IdeIndicatorHistoryEntry[] {
  return history.filter(
    (row): row is IdeIndicatorHistoryEntry => row.kind === "indicator"
  );
}
