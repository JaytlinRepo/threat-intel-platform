/**
 * Step 6 — blind-spot sampler. The correctness spine of the whole loop: the
 * oracle only ever reveals what it happens to see, so if we never re-check
 * LOW-scored indicators, the model can quietly reinforce its own under-scoring.
 * This deterministically samples a fraction of low-scored, matured, still-
 * unrevealed verdicts to re-enrich/re-submit to the oracle — actively probing
 * the blind region instead of waiting for it to surface on its own.
 */

import type { LedgeredVerdict } from "./ledger";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Stable 0..1 hash of a string — deterministic sampling without storing state. */
function stableUnit(key: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h >>> 0) / 4294967296;
}

export interface BlindSpotSampleOptions {
  /** Fraction of eligible low-scored verdicts to re-check (0..1). Default 0.05. */
  rate?: number;
  /** Only re-check verdicts scored at least this many days ago. Default 14. */
  maturationDays?: number;
  now?: Date;
  /** Salt so successive runs rotate through different items. */
  salt?: string;
}

/**
 * Pick low-scored, matured, unrevealed verdicts to re-check. Deterministic given
 * (indicatorId, scoredAt, salt) so a run is reproducible and auditable.
 */
export function selectBlindSpotSample(
  verdicts: LedgeredVerdict[],
  options: BlindSpotSampleOptions = {}
): LedgeredVerdict[] {
  const rate = Math.max(0, Math.min(1, options.rate ?? 0.05));
  const maturationDays = options.maturationDays ?? 14;
  const now = (options.now ?? new Date()).getTime();
  const salt = options.salt ?? "";
  const matureBefore = now - maturationDays * DAY_MS;

  return verdicts.filter((v) => {
    if (v.bucket !== "low") return false;
    if (new Date(v.scoredAt).getTime() > matureBefore) return false;
    return stableUnit(`${v.indicatorId}|${v.scoredAt}|${salt}`) < rate;
  });
}
