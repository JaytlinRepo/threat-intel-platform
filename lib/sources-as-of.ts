/**
 * Point-in-time Source catalog from append-only SourceHistory snapshots.
 */

import type { Source } from "@/lib/types";

export type SourceHistorySnapshot = {
  sourceId: string;
  payload: Source | Record<string, unknown>;
  effectiveFrom: Date | string;
};

/** Resolve each sourceId to the latest snapshot with effectiveFrom <= asOf. */
export function sourcesAsOf(
  history: readonly SourceHistorySnapshot[],
  asOf: Date
): Record<string, Source> {
  const asOfMs = asOf.getTime();
  const latestBySource = new Map<string, SourceHistorySnapshot>();

  for (const row of history) {
    const effectiveMs = new Date(row.effectiveFrom).getTime();
    if (Number.isNaN(effectiveMs) || effectiveMs > asOfMs) continue;
    const prev = latestBySource.get(row.sourceId);
    if (!prev || new Date(prev.effectiveFrom).getTime() < effectiveMs) {
      latestBySource.set(row.sourceId, row);
    }
  }

  const catalog: Record<string, Source> = {};
  for (const [sourceId, row] of latestBySource) {
    const payload = row.payload as Source;
    catalog[sourceId] = { ...payload, id: sourceId };
  }
  return catalog;
}
