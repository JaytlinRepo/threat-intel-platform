/**
 * Step 4 — production OracleFeed over the held-out authority feeds. Malicious
 * authorities (KEV, abuse.ch, blocklists, sinkhole) confirm bad; benign
 * authorities (top-lists, GreyNoise RIOT) confirm good. Malicious takes
 * precedence (a blocklist hit outweighs top-list membership).
 *
 * The authority queries are injected (`LiveOracleFeedDeps`) so the actual
 * feed/API calls are wired + finetuned separately; the default confirms nothing
 * (safe no-op) until real feeds are connected. This keeps the loop structurally
 * complete and testable without live network dependencies.
 */

import type { LedgeredVerdict, OracleOutcome } from "./ledger";
import type { OracleFeed } from "./oracle-feed";

export interface AuthorityConfirmation {
  source: string; // e.g. "src_cisa_kev", "src_toplist"
  at: Date; // when the authority first confirmed
}

type IndicatorRef = Pick<LedgeredVerdict, "indicatorId" | "value" | "type">;

export interface LiveOracleFeedDeps {
  /** Query held-out MALICIOUS authorities. Return the first confirmation, or null. */
  confirmMalicious: (entry: IndicatorRef, asOf: Date) => Promise<AuthorityConfirmation | null>;
  /** Query held-out BENIGN authorities. Return the first confirmation, or null. */
  confirmBenign: (entry: IndicatorRef, asOf: Date) => Promise<AuthorityConfirmation | null>;
}

/** Default: confirms nothing (everything stays unrevealed) until real feeds wired. */
export const NULL_ORACLE_DEPS: LiveOracleFeedDeps = {
  confirmMalicious: async () => null,
  confirmBenign: async () => null,
};

export class LiveOracleFeed implements OracleFeed {
  constructor(private readonly deps: LiveOracleFeedDeps = NULL_ORACLE_DEPS) {}

  async lookup(
    entry: Pick<LedgeredVerdict, "indicatorId" | "value" | "type">,
    asOf: Date
  ): Promise<OracleOutcome | null> {
    const malicious = await this.deps.confirmMalicious(entry, asOf);
    if (malicious) {
      return {
        indicatorId: entry.indicatorId,
        disposition: "confirmed_malicious",
        revealedAt: malicious.at.toISOString(),
        revealingSources: [malicious.source],
      };
    }
    const benign = await this.deps.confirmBenign(entry, asOf);
    if (benign) {
      return {
        indicatorId: entry.indicatorId,
        disposition: "confirmed_benign",
        revealedAt: benign.at.toISOString(),
        revealingSources: [benign.source],
      };
    }
    return null; // unrevealed / censored
  }
}
