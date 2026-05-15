// Source agreement — given the evidence for an indicator, how many distinct
// sources are saying it's malicious vs how many are pushing back? Real
// judgment signal the analyst opens an indicator to assess; today the data is
// in evidence but buried.
//
// Pure aggregation. No store reads, no side effects.

import type { Evidence, Source } from "./types";

export interface SourceAgreement {
  /** Distinct source IDs that touched this indicator. */
  total: number;
  /** Distinct sources whose latest claim direction is "supporting". */
  supporting: number;
  /** Distinct sources whose latest claim direction is "contradicting". */
  contradicting: number;
  /** Distinct sources whose latest claim direction is "neutral" (or unset). */
  neutral: number;
  /** Names of supporting sources, sorted by reliability descending. For
   *  rendering "GreyNoise, Mandiant, +3" inline. */
  supportingNames: string[];
  /** Names of contradicting sources, sorted by reliability descending. */
  contradictingNames: string[];
}

/**
 * Compute source agreement for one indicator. A source's direction is taken
 * from its latest evidence claim (claims sort by `assertedAt` ascending; the
 * last one wins). This matches how the analyst would read a contradiction —
 * the freshest claim is the source's current position.
 */
export function computeSourceAgreement(
  indicatorId: string,
  evidence: Evidence[],
  sourcesById: Record<string, Source>
): SourceAgreement {
  // Latest claim per source, by assertedAt.
  const latestBySource = new Map<string, Evidence>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    const prev = latestBySource.get(ev.sourceId);
    if (!prev || new Date(ev.assertedAt).getTime() > new Date(prev.assertedAt).getTime()) {
      latestBySource.set(ev.sourceId, ev);
    }
  }

  let supporting = 0;
  let contradicting = 0;
  let neutral = 0;
  const supportingList: { name: string; reliability: number }[] = [];
  const contradictingList: { name: string; reliability: number }[] = [];

  for (const [sourceId, ev] of latestBySource) {
    const source = sourcesById[sourceId];
    const name = source?.name ?? sourceId;
    const reliability = source?.reliability ?? 0;
    if (ev.signal === "supporting") {
      supporting += 1;
      supportingList.push({ name, reliability });
    } else if (ev.signal === "contradicting") {
      contradicting += 1;
      contradictingList.push({ name, reliability });
    } else {
      neutral += 1;
    }
  }

  const byReliabilityDesc = (a: { reliability: number }, b: { reliability: number }) =>
    b.reliability - a.reliability;
  supportingList.sort(byReliabilityDesc);
  contradictingList.sort(byReliabilityDesc);

  return {
    total: latestBySource.size,
    supporting,
    contradicting,
    neutral,
    supportingNames: supportingList.map((s) => s.name),
    contradictingNames: contradictingList.map((s) => s.name),
  };
}
