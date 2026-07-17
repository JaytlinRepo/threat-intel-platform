/**
 * Oracle-join job — the scheduled step that turns matured verdicts into labels.
 *
 * For every ledgered verdict old enough that truth has had time to arrive
 * (`maturationDays`) and not yet labeled, ask the held-out OracleFeed what the
 * indicator became. If revealed, write the outcome + lead time back to the
 * ledger. Runs nightly in production; pure orchestration over the repository +
 * feed interfaces, so it's fully testable without a DB or network.
 */

import type { OracleFeed } from "./oracle-feed";
import type { OutcomeLedgerRepository } from "./repository";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface OracleJoinResult {
  examined: number;
  labeled: number;
  confirmedMalicious: number;
  confirmedBenign: number;
}

export interface OracleJoinOptions {
  repo: OutcomeLedgerRepository;
  feed: OracleFeed;
  now?: Date;
  /** Only join verdicts scored at least this many days ago — truth needs time to
   *  arrive, and joining too early biases toward fast-revealing (commodity)
   *  threats. Default 14. */
  maturationDays?: number;
  /** Cap work per run. */
  limit?: number;
}

export async function runOracleJoin(options: OracleJoinOptions): Promise<OracleJoinResult> {
  const { repo, feed } = options;
  const now = options.now ?? new Date();
  const maturationDays = options.maturationDays ?? 14;
  const before = new Date(now.getTime() - maturationDays * DAY_MS);

  const matured = await repo.listUnrevealedScoredBefore(before, options.limit);
  const result: OracleJoinResult = {
    examined: matured.length,
    labeled: 0,
    confirmedMalicious: 0,
    confirmedBenign: 0,
  };

  for (const verdict of matured) {
    const outcome = await feed.lookup(verdict, now);
    if (!outcome || outcome.disposition === "unrevealed") continue;
    const leadTimeDays = outcome.revealedAt
      ? (new Date(outcome.revealedAt).getTime() - new Date(verdict.scoredAt).getTime()) / DAY_MS
      : null;
    await repo.applyOutcome(verdict.tenantId, verdict.indicatorId, outcome, leadTimeDays);
    result.labeled += 1;
    if (outcome.disposition === "confirmed_malicious") result.confirmedMalicious += 1;
    else if (outcome.disposition === "confirmed_benign") result.confirmedBenign += 1;
  }

  return result;
}
