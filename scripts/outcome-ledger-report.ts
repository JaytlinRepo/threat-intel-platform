// End-to-end validation of the outcome-ledger spine on 1000 multi-source
// indicators: score at T (oracle held out) → join oracle reveals at T+N →
// calibration curve, lead time, blind spots. Run: npx tsx scripts/outcome-ledger-report.ts

import {
  buildSyntheticOutcomeCorpus,
  outcomeCorpusSources,
} from "../lib/outcome-ledger/synthetic-outcomes";
import { ledgerCorpus } from "../lib/outcome-ledger/run";
import { joinOutcomes } from "../lib/outcome-ledger/ledger";
import {
  blindSpots,
  calibrationCurve,
  leadTimeStats,
  summarizeLedger,
} from "../lib/outcome-ledger/metrics";

function pct(x: number | null): string {
  return x === null ? "  —  " : `${(x * 100).toFixed(1)}%`;
}

function main(): void {
  const cases = buildSyntheticOutcomeCorpus({ n: 1000 });
  const sources = outcomeCorpusSources();
  const verdicts = ledgerCorpus(cases, sources);
  const labeled = joinOutcomes(
    verdicts,
    cases.map((c) => c.oracle)
  );

  const summary = summarizeLedger(labeled);
  console.log(`Outcome ledger — ${summary.verdicts} indicators (multi-source, external scope)\n`);
  console.log(
    `Revealed by oracle: ${summary.revealed}  ` +
      `(malicious ${summary.confirmedMalicious}, benign ${summary.confirmedBenign})  ` +
      `| censored/unrevealed: ${summary.unrevealed}`
  );
  console.log(`Brier score (lower better): ${summary.brier?.toFixed(3)}`);
  console.log(`Calibration monotonicity: ${pct(summary.calibrationMonotonicity)}\n`);

  console.log("Calibration curve — observed confirmed-malicious rate by score band:");
  console.log("  band        n   revealed  mal-rate");
  for (const b of calibrationCurve(labeled)) {
    console.log(
      `  ${b.label.padEnd(10)} ${String(b.total).padStart(4)}   ${String(b.revealed).padStart(6)}   ${pct(
        b.observedMaliciousRate
      ).padStart(7)}`
    );
  }

  const lt = leadTimeStats(labeled);
  console.log(
    `\nLead time over oracle (score≥200, confirmed-malicious, n=${lt.n}): ` +
      `median ${lt.medianDays.toFixed(1)}d  [p25 ${lt.p25.toFixed(1)}, p75 ${lt.p75.toFixed(1)}]`
  );

  const bs = blindSpots(labeled);
  console.log(`\nBlind spots — LOW-scored, oracle-confirmed malicious: ${bs.length}`);
  for (const l of bs.slice(0, 5)) {
    console.log(
      `  ${l.verdict.value.padEnd(20)} score ${Math.round(l.verdict.score)
        .toString()
        .padStart(3)}  revealed +${(l.leadTimeDays ?? 0).toFixed(0)}d by ${l.outcome.revealingSources.join(",")}`
    );
  }
  console.log("\n→ These blind spots are the self-supervised training signal triage never surfaces.");
}

main();
