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
import {
  loadFeodoBlocklist,
  loadMalwareBazaarRecent,
  loadUrlhausOnline,
} from "../lib/outcome-ledger/oracle-sources";
import {
  buildOracleAnchoredSnapshot,
  type OracleIocCandidate,
} from "../lib/calibration/build-oracle-anchored-snapshot";
import {
  evaluateOracleIndependence,
} from "../lib/calibration/oracle-anchored-corpus";
import type { IndicatorType, IntegrationKind } from "../lib/types";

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
  // Per-feed caps: [maxPerMaliciousFeed] [maxBenign]. Each abuse.ch product
  // contributes up to maxPerFeed, so the malicious set spans ip/hash/url — not
  // a single feed's worth of one IOC type.
  const maxPerFeed = Number(process.argv[2] ?? 400);
  const maxBenign = Number(process.argv[3] ?? BENIGN_ANCHORS.length);
  const tenantId = bootstrapTenantId();

  const [feodo, mbHashes, urlhaus] = await Promise.all([
    loadFeodoBlocklist(fetch),
    loadMalwareBazaarRecent(fetch),
    loadUrlhausOnline(fetch),
  ]);

  const feodoCandidates: OracleIocCandidate[] = [...feodo.keys()]
    .slice(0, maxPerFeed)
    .map((ip) => ({
      type: "ip",
      value: ip,
      disposition: "confirmed_malicious",
      revealingSources: ["src_abuse_ch"],
      labelFeed: "feodo",
    }));
  const mbCandidates: OracleIocCandidate[] = [...mbHashes]
    .slice(0, maxPerFeed)
    .map((sha256) => ({
      type: "hash_sha256",
      value: sha256,
      disposition: "confirmed_malicious",
      revealingSources: ["src_abuse_ch"],
      labelFeed: "malwarebazaar",
    }));
  const urlhausCandidates: OracleIocCandidate[] = [...urlhaus.urls]
    .slice(0, maxPerFeed)
    .map((url) => ({
      type: "url",
      value: url,
      disposition: "confirmed_malicious",
      revealingSources: ["src_abuse_ch"],
      labelFeed: "urlhaus",
    }));
  const maliciousCandidates = [...feodoCandidates, ...mbCandidates, ...urlhausCandidates];

  const benignCandidates: OracleIocCandidate[] = BENIGN_ANCHORS.slice(0, maxBenign).map((d) => ({
    type: "domain",
    value: d,
    disposition: "confirmed_benign",
    revealingSources: ["src_toplist"],
    labelFeed: "toplist",
  }));

  console.log(
    `abuse.ch — Feodo IPs: ${feodo.size} (using ${feodoCandidates.length}) · ` +
      `MalwareBazaar hashes: ${mbHashes.size} (using ${mbCandidates.length}) · ` +
      `URLhaus URLs: ${urlhaus.urls.size} (using ${urlhausCandidates.length}) · ` +
      `benign anchors: ${benignCandidates.length}`
  );

  // Per-tenant server credential resolver, memoized per kind.
  const credCache = new Map<IntegrationKind, Record<string, string>>();
  const resolveCredentials = (kind: IntegrationKind) => credCache.get(kind) ?? {};
  const enrichTypes: IndicatorType[] = ["ip", "domain", "url", "hash_sha256"];
  for (const type of enrichTypes) {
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

  // Yield per feed: candidates ATTEMPTED vs cases RETAINED after the leakage
  // strip. A high dropout is a selection effect (only IOCs with independent
  // surviving evidence make it in) and must be read alongside accuracy — a
  // 90% number over the 13% that survived is not a 90% number over the feed.
  const attemptedByFeed: Record<string, number> = {
    feodo: feodoCandidates.length,
    malwarebazaar: mbCandidates.length,
    urlhaus: urlhausCandidates.length,
    toplist: benignCandidates.length,
  };
  const retainedByFeed: Record<string, number> = {};
  for (const c of snapshot.cases) {
    const feed = c.labelFeed ?? "unknown";
    retainedByFeed[feed] = (retainedByFeed[feed] ?? 0) + 1;
  }
  console.log(`\nYield per feed (attempted → retained after leakage strip):`);
  for (const feed of Object.keys(attemptedByFeed)) {
    const attempted = attemptedByFeed[feed];
    const retained = retainedByFeed[feed] ?? 0;
    const dropPct = attempted === 0 ? 0 : Math.round((1 - retained / attempted) * 100);
    console.log(`   · ${feed.padEnd(13)} ${retained}/${attempted} retained (${dropPct}% dropout)`);
  }

  // Immediate real-world readout: how does the CURRENT model do on real truth?
  // Report the raw direction accuracy AND both laundering bounds — OPTIMISTIC
  // (excludes only confirmed VT⊃abuse.ch redistribution; a ceiling) and STRICT
  // (only first-party-observation evidence; the honest floor).
  const metrics = evaluateOracleIndependence(snapshot);
  const pct = (v: number | null) => (v === null ? "—" : (v * 100).toFixed(0) + "%");
  // A bound's directionAccuracy over a POSITIVES-FREE subset is benign specificity
  // in disguise — surface malicious count + recall so the two never read alike.
  const boundLine = (label: string, b: typeof metrics.optimistic, extra: string) => {
    if (b.total === 0) return `\n  ${label}: — (no independent cases; ${extra})`;
    const recall =
      b.malicious === 0
        ? `NO independent malicious cases → accuracy is benign-only`
        : `malicious recall ${pct(b.maliciousRecall)} over ${b.malicious} positives`;
    return (
      `\n  ${label}: dir ${pct(b.directionAccuracy)} over ${b.total} ` +
      `(mal ${b.malicious} / ben ${b.benign}; ${extra})` +
      `\n      → ${recall}`
    );
  };
  console.log(
    `\nCurrent model vs oracle-anchored truth:` +
      `\n  cases: ${metrics.total} (mal ${metrics.malicious} / ben ${metrics.benign})` +
      `\n  malicious recall:    ${pct(metrics.maliciousRecall)}` +
      `\n  benign specificity:  ${pct(metrics.benignSpecificity)}` +
      `\n  direction accuracy:  ${pct(metrics.directionAccuracy)} (all cases)` +
      boundLine("INDEPENDENT (optimistic)", metrics.optimistic, `excl. ${metrics.launderedCases} confirmed-laundered`) +
      boundLine("INDEPENDENT (strict)", metrics.strict, `also excl. ${metrics.suspectedLaunderedCases} suspected`)
  );
  console.log(`\n  Direction accuracy by feed (label reliability in parens):`);
  for (const feed of Object.keys(metrics.perFeed) as Array<keyof typeof metrics.perFeed>) {
    const f = metrics.perFeed[feed];
    if (f.total === 0) continue;
    console.log(
      `   · ${String(feed).padEnd(13)} ${pct(f.directionAccuracy)} over ${f.total} ` +
        `(reliability ${f.labelReliability.toFixed(2)})`
    );
  }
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
