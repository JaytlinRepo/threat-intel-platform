/**
 * OracleFeed — queries the held-out authority feeds for what an indicator
 * objectively BECAME by `asOf`. Returns null when still unrevealed (censored).
 *
 * Production impl queries the real held-out feeds (KEV, abuse.ch, blocklists,
 * sinkhole for malicious; top-lists / RIOT for benign). Here we provide a
 * corpus-backed impl so the whole loop (record → mature → join → label) is
 * testable deterministically.
 */

import type { LedgeredVerdict, OracleOutcome } from "./ledger";
import type { OutcomeCase } from "./synthetic-outcomes";

export interface OracleFeed {
  /** What the indicator became, as known at `asOf`. Only reveals outcomes whose
   *  `revealedAt` has actually occurred by `asOf` (truth arrives over time). */
  lookup(
    entry: Pick<LedgeredVerdict, "indicatorId" | "value" | "type">,
    asOf: Date
  ): Promise<OracleOutcome | null>;
}

/** Corpus-backed oracle for tests/demos — reveals a case's outcome only once its
 *  reveal date has passed relative to `asOf` (models truth arriving late). */
export class CorpusOracleFeed implements OracleFeed {
  private readonly byId: Map<string, OutcomeCase>;

  constructor(cases: OutcomeCase[]) {
    this.byId = new Map(cases.map((c) => [c.indicator.id, c]));
  }

  async lookup(
    entry: Pick<LedgeredVerdict, "indicatorId">,
    asOf: Date
  ): Promise<OracleOutcome | null> {
    const oracle = this.byId.get(entry.indicatorId)?.oracle;
    if (!oracle || oracle.disposition === "unrevealed") return null;
    // Truth is only visible once the reveal has happened.
    if (oracle.revealedAt && new Date(oracle.revealedAt).getTime() > asOf.getTime()) return null;
    return oracle;
  }
}
