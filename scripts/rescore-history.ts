// READ-ONLY: re-score every real past lookup (LookupSession.enrichmentJson) with
// the CURRENT scoring engine, offline (no re-enrichment, no network). Reports the
// as-observed verdict each stored indicator gets today, plus the analyst's own
// recorded disposition where present. Never writes back.
//
// Usage: npx tsx scripts/rescore-history.ts [type|all]
import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.dev.local") });

import { PrismaClient } from "@prisma/client";
import { buildLookupVerdict } from "../lib/ide/verdict";
import { bucketFromScore } from "../lib/scoring";
import type { LookupSessionRecord } from "../lib/ide/lookup-repository";
import type { EnrichmentResult } from "../lib/enrichment/types";
import type { IndicatorType } from "../lib/types";

const typeFilter = process.argv[2] ?? "all";

function recordFrom(row: any): LookupSessionRecord {
  return {
    id: row.id,
    indicatorType: row.indicatorType as IndicatorType,
    value: row.value,
    normalizedValue: row.normalizedValue,
    enrichment: row.enrichmentJson as EnrichmentResult | null,
    brief: null,
    mitreTechniqueIds: row.mitreTechniqueIds,
    inferredActivityClass: row.inferredActivityClass,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    lastViewedAt: row.lastViewedAt.toISOString(),
  };
}

async function main() {
  const prisma = new PrismaClient();
  const where = typeFilter === "all" ? {} : { indicatorType: typeFilter };
  // Explicit select: dev DB is behind the Prisma schema (analystOutcome not migrated),
  // so a default findMany (SELECT *) errors. Pull only columns known to exist.
  const rows = await prisma.lookupSession.findMany({
    where,
    orderBy: { lastViewedAt: "desc" },
    select: {
      id: true,
      indicatorType: true,
      value: true,
      normalizedValue: true,
      enrichmentJson: true,
      mitreTechniqueIds: true,
      inferredActivityClass: true,
      notes: true,
      createdAt: true,
      lastViewedAt: true,
    },
  });
  console.log(`Re-scoring ${rows.length} stored lookups (${typeFilter}), current engine, as-observed\n`);
  console.log(
    "INDICATOR".padEnd(46),
    "TYPE".padEnd(12),
    "SCORE".padStart(7),
    "BUCKET".padEnd(10),
    "COMPL".padStart(6),
    "SRC".padStart(4),
    "ACTIVITY-CLASS"
  );
  console.log("─".repeat(110));

  const bucketCounts: Record<string, number> = {};
  let scored = 0;
  let noEvidence = 0;

  for (const row of rows) {
    const bundle = buildLookupVerdict(recordFrom(row));
    const disp = row.inferredActivityClass ?? "";
    if (!bundle) {
      noEvidence++;
      console.log(row.normalizedValue.padEnd(46), String(row.indicatorType).padEnd(12), "—".padStart(7), "no-evidence".padEnd(10), "—".padStart(6), "—".padStart(4), disp);
      continue;
    }
    scored++;
    const score = bundle.verdict.score;
    const bucket = bucketFromScore(score);
    bucketCounts[bucket] = (bucketCounts[bucket] ?? 0) + 1;
    console.log(
      row.normalizedValue.padEnd(46),
      String(row.indicatorType).padEnd(12),
      score.toFixed(0).padStart(7),
      bucket.padEnd(10),
      bundle.verdict.completeness.toFixed(2).padStart(6),
      String(bundle.verdict.decomposition.length).padStart(4),
      disp
    );
  }

  console.log("─".repeat(110));
  console.log(`scored=${scored}  no-evidence=${noEvidence}  buckets=${JSON.stringify(bucketCounts)}`);
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
