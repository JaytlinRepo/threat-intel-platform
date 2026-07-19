// Re-enrich dev indicators live with the CURRENT pipeline (OpenPhish + Google
// Safe Browsing + tightened OTX) and compare the new verdict score to the stored
// one. Read-only: never writes back to the DB. Throttled to respect VT free-tier.
//
// Usage: npx tsx scripts/score-dev-indicators.ts [domain|ip|all] [delayMs]
import { config } from "dotenv";
import { resolve } from "node:path";
// Vendor keys (OTX, abuse.ch, Google Safe Browsing) live in .env.local; the dev
// DATABASE_URL lives in .env.dev.local. Load keys first, then the DB URL (dotenv
// won't override already-set vars, so .env.local keys win and DB URL fills in).
config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.dev.local") });

import { PrismaClient } from "@prisma/client";
import { enrichIndicator, applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { buildLookupVerdict } from "../lib/ide/verdict";
import { bucketFromScore } from "../lib/scoring";
import type { LookupSessionRecord } from "../lib/ide/lookup-repository";
import type { EnrichmentResult } from "../lib/enrichment/types";
import type { IndicatorType } from "../lib/types";

const typeFilter = process.argv[2] ?? "domain";
const delayMs = Number(process.argv[3] ?? 16000);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function recordFrom(row: any, enrichment: EnrichmentResult | null): LookupSessionRecord {
  return {
    id: row.id,
    indicatorType: row.indicatorType as IndicatorType,
    value: row.value,
    normalizedValue: row.normalizedValue,
    enrichment,
    brief: null,
    mitreTechniqueIds: row.mitreTechniqueIds,
    inferredActivityClass: row.inferredActivityClass,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    lastViewedAt: row.lastViewedAt.toISOString(),
  };
}

function scoreOf(row: any, enrichment: EnrichmentResult | null): number | null {
  return buildLookupVerdict(recordFrom(row, enrichment))?.verdict.score ?? null;
}

function sourceClaim(enr: EnrichmentResult | null, kind: string) {
  return (enr?.sources ?? []).find((s) => s.kind === kind);
}

async function main() {
  const prisma = new PrismaClient();
  const where = typeFilter === "all" ? {} : { indicatorType: typeFilter };
  const rows = await prisma.lookupSession.findMany({ where, orderBy: { lastViewedAt: "desc" } });
  console.log(`Re-scoring ${rows.length} ${typeFilter} indicators (delay ${delayMs}ms)\n`);
  console.log(
    "INDICATOR".padEnd(46),
    "OLD".padStart(6),
    "NEW".padStart(6),
    "Δ".padStart(7),
    "BUCKET(old→new)".padEnd(20),
    "NEW-SOURCE / OTX"
  );
  console.log("─".repeat(120));

  for (const row of rows) {
    const oldEnr = row.enrichmentJson as EnrichmentResult | null;
    const oldScore = scoreOf(row, oldEnr);

    const kinds = applicableEnrichmentKinds(row.indicatorType as IndicatorType);
    const credMap = new Map(
      await Promise.all(
        kinds.map(async (k) => [k, await resolveServerCredentialsForKind(row.tenantId, k, [])] as const)
      )
    );
    let newEnr: EnrichmentResult | null = null;
    let err = "";
    try {
      newEnr = await enrichIndicator({
        tenantId: row.tenantId,
        indicatorType: row.indicatorType as IndicatorType,
        indicatorValue: row.normalizedValue,
        bypassCache: true,
        toolPlanMode: "standard",
        resolveCredentials: (k) => credMap.get(k) ?? {},
      });
    } catch (e) {
      err = (e as Error).message;
    }
    const newScore = newEnr ? scoreOf(row, newEnr) : null;

    const gsb = sourceClaim(newEnr, "google_safe_browsing");
    const op = sourceClaim(newEnr, "openphish");
    const otx = sourceClaim(newEnr, "alienvault_otx");
    const notes: string[] = [];
    if (gsb?.claims.length) notes.push(`GSB✓(${gsb.claims[0].hints?.tags?.join(",")})`);
    else if (gsb) notes.push(`gsb:${gsb.status}`);
    if (op?.claims.length) notes.push("OpenPhish✓");
    else if (op) notes.push(`op:${op.status}`);
    if (otx?.claims.length) notes.push(`otx:${otx.claims.map((c) => c.signal).join("/")}`);
    if (err) notes.push(`ERR:${err.slice(0, 40)}`);

    const delta = oldScore != null && newScore != null ? newScore - oldScore : NaN;
    const buckets = `${oldScore != null ? bucketFromScore(oldScore) : "—"}→${newScore != null ? bucketFromScore(newScore) : "—"}`;
    const mark = Number.isNaN(delta) ? "" : Math.abs(delta) >= 50 ? (delta > 0 ? "▲" : "▼") : "";
    console.log(
      row.normalizedValue.padEnd(46),
      String(oldScore?.toFixed(0) ?? "—").padStart(6),
      String(newScore?.toFixed(0) ?? "—").padStart(6),
      `${mark}${Number.isNaN(delta) ? "—" : delta.toFixed(0)}`.padStart(7),
      buckets.padEnd(20),
      notes.join("  ")
    );
    await sleep(delayMs);
  }
  await prisma.$disconnect();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
