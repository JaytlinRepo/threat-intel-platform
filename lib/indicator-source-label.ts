import { computeSourceAgreement } from "./source-agreement";
import type { Evidence, Source } from "./types";

export function indicatorSourceLabel(
  indicatorId: string,
  indicatorEvidence: Evidence[],
  sourcesById: Record<string, Source>
): string {
  const agreement = computeSourceAgreement(indicatorId, indicatorEvidence, sourcesById);
  if (agreement.supportingNames.length > 0) {
    const [first, ...rest] = agreement.supportingNames;
    return rest.length > 0 ? `${first} +${rest.length}` : first!;
  }

  const latest = indicatorEvidence.reduce<Evidence | undefined>((best, e) => {
    if (e.subjectId !== indicatorId) return best;
    if (!best || new Date(e.assertedAt).getTime() > new Date(best.assertedAt).getTime()) {
      return e;
    }
    return best;
  }, undefined);

  if (latest) return sourcesById[latest.sourceId]?.name ?? latest.sourceId;
  return "—";
}
