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

/** Verdicts old enough that truth has had time to arrive and not yet labeled.
 *  DB-only — safe to run inside a short transaction. */
export async function listMaturedForJoin(options: {
  repo: OutcomeLedgerRepository;
  now?: Date;
  maturationDays?: number;
  limit?: number;
}) {
  const now = options.now ?? new Date();
  const maturationDays = options.maturationDays ?? 14;
  const before = new Date(now.getTime() - maturationDays * DAY_MS);
  return options.repo.listUnrevealedScoredBefore(before, options.limit);
}

export interface OracleLookupResult {
  verdict: import("./ledger").LedgeredVerdict;
  outcome: import("./ledger").OracleOutcome;
  leadTimeDays: number | null;
}

/** Query the held-out oracle feed for each matured verdict. Pure network I/O —
 *  must run OUTSIDE any DB transaction so a slow feed can't hold a connection. */
export async function lookupOracleOutcomes(options: {
  feed: OracleFeed;
  matured: import("./ledger").LedgeredVerdict[];
  now?: Date;
}): Promise<OracleLookupResult[]> {
  const now = options.now ?? new Date();
  const results: OracleLookupResult[] = [];
  for (const verdict of options.matured) {
    const outcome = await options.feed.lookup(verdict, now);
    if (!outcome || outcome.disposition === "unrevealed") continue;
    const leadTimeDays = outcome.revealedAt
      ? (new Date(outcome.revealedAt).getTime() - new Date(verdict.scoredAt).getTime()) / DAY_MS
      : null;
    results.push({ verdict, outcome, leadTimeDays });
  }
  return results;
}

/** Write matured lookup results back to the ledger. DB-only — safe inside a
 *  short transaction. */
export async function applyOracleOutcomes(options: {
  repo: OutcomeLedgerRepository;
  results: OracleLookupResult[];
  examined: number;
}): Promise<OracleJoinResult> {
  const result: OracleJoinResult = {
    examined: options.examined,
    labeled: 0,
    confirmedMalicious: 0,
    confirmedBenign: 0,
  };
  for (const { verdict, outcome, leadTimeDays } of options.results) {
    await options.repo.applyOutcome(verdict.tenantId, verdict.indicatorId, outcome, leadTimeDays);
    result.labeled += 1;
    if (outcome.disposition === "confirmed_malicious") result.confirmedMalicious += 1;
    else if (outcome.disposition === "confirmed_benign") result.confirmedBenign += 1;
  }
  return result;
}

/** Convenience composition of list → lookup → apply for callers (tests, the
 *  in-memory repo) that don't need the phases split across transactions. */
export async function runOracleJoin(options: OracleJoinOptions): Promise<OracleJoinResult> {
  const matured = await listMaturedForJoin(options);
  const results = await lookupOracleOutcomes({ feed: options.feed, matured, now: options.now });
  return applyOracleOutcomes({ repo: options.repo, results, examined: matured.length });
}
