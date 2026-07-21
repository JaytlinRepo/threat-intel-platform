import type { Evidence } from "./types";

/** Build an indicatorId → evidence[] map for O(1) inventory row lookups. */
export function indexEvidenceByIndicatorId(evidence: Evidence[]): Map<string, Evidence[]> {
  const byIndicatorId = new Map<string, Evidence[]>();
  for (const item of evidence) {
    if (item.subjectKind !== "indicator") continue;
    const existing = byIndicatorId.get(item.subjectId);
    if (existing) existing.push(item);
    else byIndicatorId.set(item.subjectId, [item]);
  }
  return byIndicatorId;
}
