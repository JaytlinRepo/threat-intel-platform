/**
 * Live outcome-ledger deposits from Lookup — gated so write volume can be
 * watched before full rollout.
 *
 * Opt-in: OUTCOME_LEDGER_LIVE=1 (or true/on). Default off — dark-launch until
 * write volume/perf is observed. Also requires persistence (DATABASE_URL /
 * USE_PERSISTENCE≠0) via the caller.
 */

export function isOutcomeLedgerLiveEnabled(): boolean {
  const raw = process.env.OUTCOME_LEDGER_LIVE?.trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "on";
}
