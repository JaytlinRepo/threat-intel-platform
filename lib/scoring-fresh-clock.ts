/**
 * Fresh-scoring clock — sample the scoring instant FROM THE EVIDENCE, not from a
 * separately-sampled wall-clock.
 *
 * The recurring failure this eliminates: a caller samples `now` (or `capturedAt`)
 * BEFORE running enrichment, evidence is then stamped with an `assertedAt` a few
 * seconds LATER (during enrichment), and scoring at the pre-sampled clock trips
 * `selectActiveEvidence`'s as-of filter (`assertedAt > now` ⇒ dropped) — silently
 * discarding the strongest rows while still returning a plausible-looking number.
 * It bit the corroboration-depth backtest and the Tor-guard builder the same way
 * (a corroborated Tor exit collapsed from ~314 to ~49).
 *
 * The as-of filter is CORRECT — dropping later assertions is the whole point of
 * historical replay (outcome ledger, decay tests, oracle track). So the fix is not
 * to weaken the engine; it is to stop sampling the clock too early. A clock derived
 * as `max(assertedAt) + ε` can never predate an active row, so the drop is
 * structurally impossible rather than merely caught after the fact.
 *
 * Deterministic by default: with no `floor`, the clock is a pure function of the
 * evidence, so a frozen snapshot re-scores to the same number every time (what a
 * committed calibration/guard snapshot needs). Pass `floor: new Date()` only for
 * genuinely live scoring that must be at-least-now.
 */

import { selectActiveEvidence } from "./scoring";
import type { Evidence } from "./types";

/** +1s past the newest assertion: strictly after every row (age≈0), matching the
 *  operating point live enrichment scores at (a `new Date()` sampled just after the
 *  connectors return), without importing wall-clock nondeterminism. */
export const FRESH_CLOCK_BUFFER_MS = 1000;

/**
 * The clock at which freshly-enriched evidence should be scored: strictly after
 * the newest `assertedAt`, so no active row is dropped as future-dated.
 *
 * @param evidence  the rows about to be scored (post-enrichment).
 * @param floor     optional lower bound (e.g. `new Date()` for live scoring). When
 *                  omitted the clock is purely evidence-derived and deterministic.
 */
export function freshScoringClock(evidence: Evidence[], floor?: Date): Date {
  const latestAssertedMs = evidence.reduce((max, ev) => {
    const t = new Date(ev.assertedAt).getTime();
    return Number.isFinite(t) && t > max ? t : max;
  }, Number.NEGATIVE_INFINITY);
  const base = Math.max(
    Number.isFinite(latestAssertedMs) ? latestAssertedMs : 0,
    floor?.getTime() ?? Number.NEGATIVE_INFINITY
  );
  return new Date(base + FRESH_CLOCK_BUFFER_MS);
}

/**
 * Loud guard for callers that insist on their OWN clock (rather than
 * `freshScoringClock`): return every ACTIVE-subject row that the as-of filter
 * would silently drop as future-dated at `clock`. Empty ⇒ safe. Non-empty on a
 * fresh-scoring path means the clock was sampled before the work — the exact bug.
 */
export function futureDatedActiveEvidence(
  indicatorId: string,
  evidence: Evidence[],
  clock: Date
): Evidence[] {
  const clockMs = clock.getTime();
  const keptIds = new Set(selectActiveEvidence(indicatorId, evidence, clock).map((e) => e.id));
  return evidence.filter(
    (ev) =>
      ev.subjectKind === "indicator" &&
      ev.subjectId === indicatorId &&
      !keptIds.has(ev.id) &&
      new Date(ev.assertedAt).getTime() > clockMs
  );
}

/**
 * Throw if any active row would be dropped as future-dated at `clock`. Use on
 * fresh-scoring paths (builders, backtests) so a mis-sampled clock fails LOUD
 * instead of returning a plausible-but-hollow score.
 */
export function assertNoFutureDatedEvidence(
  indicatorId: string,
  evidence: Evidence[],
  clock: Date
): void {
  const dropped = futureDatedActiveEvidence(indicatorId, evidence, clock);
  if (dropped.length > 0) {
    const newest = dropped.reduce(
      (m, e) => (new Date(e.assertedAt).getTime() > new Date(m).getTime() ? e.assertedAt : m),
      dropped[0].assertedAt
    );
    throw new Error(
      `Fresh-scoring clock ${clock.toISOString()} predates ${dropped.length} active ` +
        `evidence row(s) for ${indicatorId} (newest assertedAt ${newest}) — the clock was ` +
        `sampled before enrichment finished. Use freshScoringClock(evidence) to derive it ` +
        `from the evidence instead.`
    );
  }
}
