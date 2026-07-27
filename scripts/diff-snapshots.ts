// READ-ONLY: pull every stored LookupSession for a given indicator value and diff
// their evidence + recomputed verdict side by side. The falsifiability test for
// reproducibility: same evidence in MUST mean same verdict out. Different evidence
// → expected ("what changed"). Identical evidence, different verdict → the central
// product claim is false. Never writes back.
//
// Usage: npx tsx scripts/diff-snapshots.ts <indicatorValue>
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

const target = process.argv[2] ?? "45.148.10.141";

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

// Canonical, order-independent fingerprint of a snapshot's scoring-relevant claims.
function claimLines(enr: EnrichmentResult | null): string[] {
  if (!enr) return [];
  const rows: string[] = [];
  const push = (src: string, c: any) =>
    rows.push(
      `${src} | ${c.claimType} | ${c.signal} | conf=${c.sourceConfidence ?? c.confidence ?? "?"} | asserted=${c.assertedAt} | ${(c.claimSummary ?? c.summary ?? "").slice(0, 90)}`
    );
  for (const c of enr.claims ?? []) push("(top)", c);
  for (const s of enr.sources ?? []) for (const c of s.claims ?? []) push(s.kind, c);
  return rows.sort();
}

async function main() {
  const prisma = new PrismaClient();
  const rows = await prisma.lookupSession.findMany({
    where: { value: target },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, indicatorType: true, value: true, normalizedValue: true,
      enrichmentJson: true, mitreTechniqueIds: true, inferredActivityClass: true,
      notes: true, createdAt: true, lastViewedAt: true,
    },
  });
  console.log(`Found ${rows.length} stored snapshot(s) for ${target}\n`);

  const fingerprints: string[][] = [];
  for (const [i, row] of rows.entries()) {
    const bundle = buildLookupVerdict(recordFrom(row));
    const score = bundle?.verdict.score ?? null;
    const asm = bundle?.verdict.assembly;
    const lines = claimLines(row.enrichmentJson as EnrichmentResult | null);
    fingerprints.push(lines);
    console.log(`── snapshot #${i} · sessionId=${row.id}`);
    console.log(`   createdAt=${row.createdAt.toISOString()}  lastViewedAt=${row.lastViewedAt.toISOString()}`);
    console.log(`   SCORE=${score != null ? `${score.toFixed(0)} (${bucketFromScore(score)})` : "—"}  claims=${lines.length}`);
    // Surface which floors/ceilings fired (the "why" behind the number).
    if (asm) {
      const fired: string[] = [];
      for (const [k, v] of Object.entries(asm)) {
        if (typeof v === "number" && v !== 0 && /Floor|Ceiling|amper|Corrobor/i.test(k)) fired.push(`${k}=${v}`);
        if (typeof v === "boolean" && v && /Floor|Ceiling|onsensus|amper/i.test(k)) fired.push(k);
      }
      if (fired.length) console.log(`   assembly-triggers: ${fired.join(", ")}`);
    }
    for (const l of lines) console.log(`     ${l}`);
    console.log("");
  }

  if (fingerprints.length >= 2) {
    const [a, b] = fingerprints;
    const setB = new Set(b);
    const setA = new Set(a);
    const onlyA = a.filter((l) => !setB.has(l));
    const onlyB = b.filter((l) => !setA.has(l));
    const identical = onlyA.length === 0 && onlyB.length === 0 && a.length === b.length;
    console.log("═".repeat(80));
    console.log(identical ? "VERDICT-INPUT DIFF: IDENTICAL evidence" : "VERDICT-INPUT DIFF: evidence DIFFERS");
    if (!identical) {
      console.log(`\n  only in #0 (${onlyA.length}):`);
      for (const l of onlyA) console.log(`   - ${l}`);
      console.log(`\n  only in #1 (${onlyB.length}):`);
      for (const l of onlyB) console.log(`   + ${l}`);
    }
  }
  await prisma.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
