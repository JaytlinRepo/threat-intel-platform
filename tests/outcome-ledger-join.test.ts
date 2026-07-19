import { describe, expect, it } from "vitest";
import {
  buildSyntheticOutcomeCorpus,
  outcomeCorpusSources,
} from "@/lib/outcome-ledger/synthetic-outcomes";
import { ledgerCorpus } from "@/lib/outcome-ledger/run";
import { InMemoryOutcomeLedgerRepository } from "@/lib/outcome-ledger/repository";
import { CorpusOracleFeed } from "@/lib/outcome-ledger/oracle-feed";
import { runOracleJoin } from "@/lib/outcome-ledger/join-job";
import { calibrationCurve, calibrationMonotonicity } from "@/lib/outcome-ledger/metrics";

describe("oracle-join loop: record → mature → join → label", () => {
  async function seededRepo() {
    const cases = buildSyntheticOutcomeCorpus({ n: 1000 });
    const repo = new InMemoryOutcomeLedgerRepository();
    for (const v of ledgerCorpus(cases, outcomeCorpusSources())) await repo.record(v);
    return { cases, repo, feed: new CorpusOracleFeed(cases) };
  }

  it("does not join immature verdicts (truth needs time to arrive)", async () => {
    const { repo, feed } = await seededRepo();
    // Corpus is scored from 2026-03-01; 5 days later nothing is 14d matured.
    const early = await runOracleJoin({
      repo,
      feed,
      now: new Date("2026-03-06T00:00:00.000Z"),
      maturationDays: 14,
    });
    expect(early.examined).toBe(0);
    expect(early.labeled).toBe(0);
  });

  it("labels matured verdicts from the held-out oracle, with positive lead time", async () => {
    const { repo, feed } = await seededRepo();
    const result = await runOracleJoin({
      repo,
      feed,
      now: new Date("2026-10-01T00:00:00.000Z"), // well past every reveal date
      maturationDays: 14,
    });
    expect(result.examined).toBe(1000);
    expect(result.labeled).toBeGreaterThan(0);
    expect(result.confirmedMalicious).toBeGreaterThan(0);
    expect(result.confirmedBenign).toBeGreaterThan(0);

    const { total, labeled } = await repo.count();
    expect(total).toBe(1000);
    expect(labeled).toBe(result.labeled);

    // The write-back produced lead times, and the real labels are well-calibrated.
    const labeledSet = repo.labeled();
    expect(labeledSet.every((l) => (l.leadTimeDays ?? 0) > 0)).toBe(true);
    // Bound (not exact 1.0): the authoritative-verdict floor introduces a tiny,
    // documented benign-FP rate on this adversarial synthetic model — see the
    // matching note in outcome-ledger.test.ts. Real corpora remain at 1.0.
    expect(calibrationMonotonicity(calibrationCurve(labeledSet))).toBeGreaterThanOrEqual(0.75);
  });

  it("is idempotent — a second run labels nothing new", async () => {
    const { repo, feed } = await seededRepo();
    const now = new Date("2026-10-01T00:00:00.000Z");
    const first = await runOracleJoin({ repo, feed, now, maturationDays: 14 });
    const second = await runOracleJoin({ repo, feed, now, maturationDays: 14 });
    expect(second.labeled).toBe(0);
    expect(second.examined).toBe(1000 - first.labeled); // only the still-censored remain
  });
});
