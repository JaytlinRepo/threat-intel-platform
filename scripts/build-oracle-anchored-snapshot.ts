/**
 * Regenerate the oracle-anchored calibration snapshot from REAL ground truth.
 *
 *   npx tsx scripts/build-oracle-anchored-snapshot.ts [maxMalicious] [maxBenign]
 *
 * Malicious IOCs come from abuse.ch Feodo Tracker (active C2 IPs); benign anchors
 * from a well-known top-domain set. Each is enriched via the SAME pipeline as a
 * Lookup, the held-out oracle source is stripped (leakage guard), and the result
 * is written to lib/calibration/oracle-anchored.snapshot.json. Needs vendor API
 * keys in the env (same as running a real lookup).
 */

import { config } from "dotenv";
import { resolve } from "node:path";
import { writeFileSync } from "node:fs";

config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.integrations.local") });

import { enrichIndicator, applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { bootstrapTenantId } from "../lib/persistence/config";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { loadFeodoBlocklist } from "../lib/outcome-ledger/oracle-sources";
import {
  buildOracleAnchoredSnapshot,
  type OracleIocCandidate,
} from "../lib/calibration/build-oracle-anchored-snapshot";
import { evaluateOracleGroundTruth, oracleAnchoredCasesFrom } from "../lib/calibration/oracle-anchored-corpus";
import type { IntegrationKind } from "../lib/types";

const SNAPSHOT_PATH = resolve(process.cwd(), "lib/calibration/oracle-anchored.snapshot.json");

// Well-known top-domain benign anchors (oracle: top-list membership).
const BENIGN_ANCHORS = [
  "google.com",
  "cloudflare.com",
  "microsoft.com",
  "amazon.com",
  "wikipedia.org",
  "github.com",
  "apple.com",
  "mozilla.org",
];

async function main() {
  const maxMalicious = Number(process.argv[2] ?? 40);
  const maxBenign = Number(process.argv[3] ?? BENIGN_ANCHORS.length);
  const tenantId = bootstrapTenantId();

  const feodo = await loadFeodoBlocklist(fetch);
  const maliciousCandidates: OracleIocCandidate[] = [...feodo.keys()]
    .slice(0, maxMalicious)
    .map((ip) => ({
      type: "ip",
      value: ip,
      disposition: "confirmed_malicious",
      revealingSources: ["src_abuse_ch"],
    }));
  const benignCandidates: OracleIocCandidate[] = BENIGN_ANCHORS.slice(0, maxBenign).map((d) => ({
    type: "domain",
    value: d,
    disposition: "confirmed_benign",
    revealingSources: ["src_toplist"],
  }));

  console.log(
    `Feodo C2 IPs: ${feodo.size} (using ${maliciousCandidates.length}) · benign anchors: ${benignCandidates.length}`
  );

  // Per-tenant server credential resolver, memoized per kind.
  const credCache = new Map<IntegrationKind, Record<string, string>>();
  const resolveCredentials = (kind: IntegrationKind) => credCache.get(kind) ?? {};
  for (const type of ["ip", "domain"] as const) {
    for (const kind of applicableEnrichmentKinds(type)) {
      if (!credCache.has(kind)) {
        credCache.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
      }
    }
  }

  const snapshot = await buildOracleAnchoredSnapshot({
    loadCandidates: async () => [...maliciousCandidates, ...benignCandidates],
    enrich: (indicatorType, indicatorValue) =>
      enrichIndicator({
        tenantId,
        indicatorType,
        indicatorValue,
        bypassCache: false,
        toolPlanMode: "standard",
        resolveCredentials,
      }),
  });

  writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2) + "\n");
  console.log(`\nWrote ${snapshot.cases.length} anchored cases → ${SNAPSHOT_PATH}`);

  // Immediate real-world readout: how does the CURRENT model do on real truth?
  const metrics = evaluateOracleGroundTruth(oracleAnchoredCasesFrom(snapshot));
  console.log(
    `\nCurrent model vs oracle-anchored truth:` +
      `\n  cases: ${metrics.total} (mal ${metrics.malicious} / ben ${metrics.benign})` +
      `\n  malicious recall:    ${metrics.maliciousRecall === null ? "—" : (metrics.maliciousRecall * 100).toFixed(0) + "%"}` +
      `\n  benign specificity:  ${metrics.benignSpecificity === null ? "—" : (metrics.benignSpecificity * 100).toFixed(0) + "%"}` +
      `\n  direction accuracy:  ${(metrics.directionAccuracy * 100).toFixed(0)}%`
  );
  if (metrics.misses.length > 0) {
    console.log(`\n  ${metrics.misses.length} direction misses (real under/over-scoring):`);
    for (const m of metrics.misses.slice(0, 20)) {
      console.log(`   · ${m.id} — oracle ${m.oracleDisposition}, model score ${m.score}`);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
