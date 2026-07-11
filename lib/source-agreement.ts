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
  /** Names of neutral sources, sorted by reliability descending. */
  neutralNames: string[];
}

/**
 * Compute source agreement for one indicator. A source's direction comes from its
 * latest *directional* claim (supporting / contradicting). Neutral telemetry
 * (passive DNS, network context) must not override a vendor reputation verdict.
 */
export function computeSourceAgreement(
  indicatorId: string,
  evidence: Evidence[],
  sourcesById: Record<string, Source>
): SourceAgreement {
  const bySource = new Map<string, Evidence[]>();
  for (const ev of evidence) {
    if (ev.subjectKind !== "indicator") continue;
    if (ev.subjectId !== indicatorId) continue;
    const rows = bySource.get(ev.sourceId) ?? [];
    rows.push(ev);
    bySource.set(ev.sourceId, rows);
  }

  const byAssertedAtDesc = (left: Evidence, right: Evidence) =>
    new Date(right.assertedAt).getTime() - new Date(left.assertedAt).getTime();

  function directionalClaimForSource(rows: Evidence[]): Evidence | undefined {
    const directional = rows.filter(
      (ev) => ev.signal === "supporting" || ev.signal === "contradicting"
    );
    if (directional.length > 0) {
      return [...directional].sort(byAssertedAtDesc)[0];
    }
    return [...rows].sort(byAssertedAtDesc)[0];
  }

  let supporting = 0;
  let contradicting = 0;
  let neutral = 0;
  const supportingList: { name: string; reliability: number }[] = [];
  const contradictingList: { name: string; reliability: number }[] = [];
  const neutralList: { name: string; reliability: number }[] = [];

  for (const [sourceId, rows] of bySource) {
    const ev = directionalClaimForSource(rows);
    if (!ev) continue;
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
      neutralList.push({ name, reliability });
    }
  }

  const byReliabilityDesc = (a: { reliability: number }, b: { reliability: number }) =>
    b.reliability - a.reliability;
  supportingList.sort(byReliabilityDesc);
  contradictingList.sort(byReliabilityDesc);
  neutralList.sort(byReliabilityDesc);

  return {
    total: bySource.size,
    supporting,
    contradicting,
    neutral,
    supportingNames: supportingList.map((s) => s.name),
    contradictingNames: contradictingList.map((s) => s.name),
    neutralNames: neutralList.map((s) => s.name),
  };
}

/**
 * Analyst-facing headline. Directions are relative to a *malicious* claim —
 * not relative to the platform score. Clean sources that match a benign score
 * must not read as "disagreeing with us."
 */
export function formatSourceAgreementHeadline(agreement: SourceAgreement): string {
  const { supporting, contradicting, neutral, total } = agreement;
  if (total === 0) return "No sources yet";

  const parts: string[] = [];

  if (supporting > 0 && contradicting > 0) {
    parts.push(`${supporting} of ${total} sources flag malicious`);
    parts.push(`${contradicting} say not malicious`);
  } else if (supporting > 0) {
    parts.push(`${supporting} of ${total} sources flag malicious`);
  } else if (contradicting > 0) {
    parts.push(`${contradicting} of ${total} sources say not malicious`);
  } else {
    parts.push(
      `${total} source${total === 1 ? "" : "s"} · no clear direction`
    );
  }

  if (neutral > 0 && (supporting > 0 || contradicting > 0)) {
    parts.push(`${neutral} neutral`);
  }

  return parts.join(" · ");
}

/** True conflict: at least one source asserts malicious and another pushes back. */
export function sourceAgreementHasContradiction(agreement: SourceAgreement): boolean {
  return agreement.supporting > 0 && agreement.contradicting > 0;
}
