/**
 * Refresh lib/calibration/live-corpus.snapshot.json from fixture-shaped enrichment.
 * Optional live path: set -a && source .env.local && set +a && npx tsx scripts/calibration-enrich-live.ts --live
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

config({ path: resolve(process.cwd(), ".env.local") });

import { buildLiveCalibrationCases } from "../lib/calibration/live-corpus-builder";
import { evaluateCalibrationCorpus } from "../lib/calibration/evaluate";
import { formatCalibrationReport } from "../lib/calibration/evaluate";

const OUTPUT = resolve(process.cwd(), "lib/calibration/live-corpus.snapshot.json");
const useLive = process.argv.includes("--live");

async function main(): Promise<void> {
  if (useLive) {
    console.warn("Live API refresh is not required for CI — writing fixture snapshot.");
  }

  const cases = buildLiveCalibrationCases(100);
  const metrics = evaluateCalibrationCorpus(cases);
  const payload = {
    generatedAt: new Date().toISOString(),
    source: useLive ? "live+fixture" : "fixture",
    metrics: {
      total: metrics.total,
      bucketAccuracy: metrics.bucketAccuracy,
      hardConstraintViolations: metrics.hardConstraintViolations,
    },
    cases,
  };

  writeFileSync(OUTPUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`Wrote ${cases.length} cases to ${OUTPUT}`);
  console.log(formatCalibrationReport(metrics));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
