/**
 * Temporal shape — a first-class object making a verdict's TIME structure
 * explicit, so "was this bad ONCE" and "is this bad NOW" stop collapsing into a
 * single scalar. A stale malicious detection and a current one are worlds apart
 * for the analyst's next move; the score alone cannot tell them apart, but the
 * observation timestamps can.
 *
 * The shape is derived purely from the evidence timestamps already on the record
 * (`observedAt`, populated by every connector from the source's own first/last-
 * seen dates) and the scoring instant (`asOf`). It NEVER changes the score — like
 * the disposition axis, it rides on the deterministic severity moat, it does not
 * spend it. It exists to (a) surface an honest first/last-seen span to the
 * analyst, and (b) GROUND the disposition axis's "clean now" inference in a real
 * "last malicious observation predates the freshest clean read" comparison
 * (the denverite.com class: 40/91 in 2023, 0/94 today).
 *
 * Malicious vs clean is read from the evidence `signal` direction:
 *   - "supporting"    → a malicious observation (even a weak one is a detection
 *                       AT THAT TIME).
 *   - "contradicting" → a clean observation (a "not bad" read at that time).
 *   - "neutral"       → context only; bounds the overall span, not the mal/clean
 *                       sub-spans.
 */

import type { Evidence, TemporalShape } from "./types";

export type { TemporalShape } from "./types";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function ms(iso: string): number {
  return new Date(iso).getTime();
}

/** Min/max ISO timestamp over a set of evidence rows (by `observedAt`). */
function span(rows: Evidence[]): { first: string | null; last: string | null } {
  if (rows.length === 0) return { first: null, last: null };
  let first = rows[0].observedAt;
  let last = rows[0].observedAt;
  for (const ev of rows) {
    if (ms(ev.observedAt) < ms(first)) first = ev.observedAt;
    if (ms(ev.observedAt) > ms(last)) last = ev.observedAt;
  }
  return { first, last };
}

/**
 * Compute the temporal shape from the active evidence set (pre-collapse — every
 * active row's timestamp counts, so a superseded-in-scoring but still-on-record
 * old detection still bounds the malicious span). Returns null when there is no
 * evidence to shape.
 */
export function computeTemporalShape(activeEvidence: Evidence[], asOf: Date): TemporalShape | null {
  if (activeEvidence.length === 0) return null;

  const malicious = activeEvidence.filter((e) => e.signal === "supporting");
  const clean = activeEvidence.filter((e) => e.signal === "contradicting");

  const overall = span(activeEvidence);
  const malSpan = span(malicious);
  const cleanSpan = span(clean);

  const asOfIso = asOf.toISOString();
  const maliciousAgeDays =
    malSpan.last !== null
      ? Math.max(0, Math.floor((asOf.getTime() - ms(malSpan.last)) / MS_PER_DAY))
      : null;

  // The malicious signal is HISTORICAL when the freshest clean read is strictly
  // newer than the last malicious observation — a later "not bad" read supersedes
  // the earlier detection in time. Structural comparison only; no age threshold.
  const cleanSupersedesMalicious =
    malSpan.last !== null && cleanSpan.last !== null && ms(cleanSpan.last) > ms(malSpan.last);

  return {
    firstSeen: overall.first,
    lastSeen: overall.last,
    firstMaliciousAt: malSpan.first,
    lastMaliciousAt: malSpan.last,
    lastCleanAt: cleanSpan.last,
    asOf: asOfIso,
    maliciousAgeDays,
    cleanSupersedesMalicious,
  };
}

/** YYYY-MM-DD slice of an ISO timestamp, for compact driver lines. */
export function isoDay(iso: string): string {
  return iso.slice(0, 10);
}
