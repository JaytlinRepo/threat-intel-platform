// Read-only: enumerate lookup-session indicators in the dev DB with their
// current stored verdict score + which enrichment sources fired.
import { config } from "dotenv";
import { resolve } from "node:path";
config({ path: resolve(process.cwd(), ".env.dev.local") });

import { PrismaClient } from "@prisma/client";
import { buildLookupVerdict } from "../lib/ide/verdict";
import type { LookupSessionRecord } from "../lib/ide/lookup-repository";
import type { EnrichmentResult } from "../lib/enrichment/types";
import type { IndicatorType } from "../lib/types";

async function main() {
  const prisma = new PrismaClient();
  const rows = await prisma.lookupSession.findMany({ orderBy: { lastViewedAt: "desc" } });
  console.log(`total lookup sessions in dev: ${rows.length}\n`);

  const byType = new Map<string, number>();
  for (const row of rows) byType.set(row.indicatorType, (byType.get(row.indicatorType) ?? 0) + 1);
  console.log("by type:", Object.fromEntries(byType), "\n");

  for (const row of rows) {
    const enrichment = row.enrichmentJson as EnrichmentResult | null;
    const record: LookupSessionRecord = {
      id: row.id,
      indicatorType: row.indicatorType as IndicatorType,
      value: row.value,
      normalizedValue: row.normalizedValue,
      enrichment,
      brief: null,
      mitreTechniqueIds: row.mitreTechniqueIds,
      inferredActivityClass: row.inferredActivityClass as LookupSessionRecord["inferredActivityClass"],
      notes: row.notes,
      createdAt: row.createdAt.toISOString(),
      lastViewedAt: row.lastViewedAt.toISOString(),
    };
    const bundle = buildLookupVerdict(record);
    const sources = (enrichment?.sources ?? [])
      .map((s) => `${s.kind}:${s.status}${s.claims.length ? `(${s.claims.length})` : ""}`)
      .join(" ");
    console.log(
      `${(row.indicatorType as string).padEnd(11)} ${row.normalizedValue.padEnd(46)} score=${String(bundle?.verdict.score ?? "—").padStart(3)} bucket=${(bundle?.verdict.bucket ?? "—").padEnd(8)} [${sources}]`
    );
  }
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
