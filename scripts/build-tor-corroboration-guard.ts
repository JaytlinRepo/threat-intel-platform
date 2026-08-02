/**
 * ONE-TIME BUILDER — freeze the depth-2 Tor-exit regression guard snapshot.
 *
 * These 14 IPs are the depth-2 corroborated Tor exits surfaced by the
 * corroboration-depth backtest (2026-07-30): each reaches strong-corroboration
 * depth 2 (AbuseIPDB≥75% + a second independent malicious dimension) yet is,
 * by OBSERVED ground truth (curated Tor-exit-list membership), shared dual-use
 * infrastructure — NOT a targeted/dedicated malicious host. In the backtest they
 * were the ENTIRE depth-2 population (targeted precision at depth 2 = 0%).
 *
 * They are frozen here as an OBSERVED-LABEL regression guard: whatever future
 * change is made to the engine (notably turning up the parked
 * `ipCorroborationCoefficientGain`, or lowering `torExitCeilingBase` to activate
 * the ceiling ramp), a real abused Tor exit at corroboration depth 2 MUST NOT be
 * pushed into the CRITICAL band by corroboration depth. The label is observed,
 * not rubric: Tor-exit membership is a factual first-party dimension.
 *
 * Enrichment reads the warm vendor cache (bypassCache:false); the backtest ran
 * the same day so no fresh vendor quota is spent. Evidence + sources are frozen
 * into lib/calibration/tor-corroboration-guard.snapshot.json and scored offline
 * thereafter. Run once:
 *   nvm use 22.5.1
 *   DATABASE_URL='postgresql://postgres:dev@localhost:5432/threat_intel' \
 *     node --import tsx scripts/build-tor-corroboration-guard.ts
 */

import { config } from "dotenv";
import { resolve } from "node:path";
import { writeFileSync, readFileSync, existsSync } from "node:fs";

config({ path: resolve(process.cwd(), ".env.dev.local") });
config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.integrations.local") });

import { enrichIndicator, applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { bootstrapTenantId } from "../lib/persistence/config";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { buildOracleAnchoredCase } from "../lib/calibration/build-oracle-anchored-snapshot";
import { computeVerdict, SCORE_FLOOR_CRITICAL } from "../lib/scoring";
import { freshScoringClock, assertNoFutureDatedEvidence } from "../lib/scoring-fresh-clock";
import { assessCorroboration } from "../lib/scoring-corroboration";
import { ipCorroborationDepth } from "../lib/scoring-ip";
import { actualBucketFromScore } from "../lib/calibration/evaluate";
import {
  TOR_GUARD_SNAPSHOT_PATH,
  type TorCorroborationGuardCase,
  type TorCorroborationGuardSnapshot,
} from "../lib/calibration/tor-corroboration-guard";
import type { IndicatorType, IntegrationKind } from "../lib/types";

// The depth-2 Tor exits from tmp/depth-backtest-1785417447882 (all s2/m2,
// observed score 204–367 = medium band, held by torExitCeiling).
const TOR_DEPTH2_IPS = [
  "107.189.5.7",
  "109.70.100.1",
  "109.70.100.4",
  "185.129.61.2",
  "185.129.62.62",
  "185.220.100.247",
  "185.220.101.109",
  "185.220.101.173",
  "185.220.101.181",
  "185.220.101.187",
  "185.220.101.188",
  "185.220.101.190",
  "185.220.101.99",
  "5.255.125.196",
];

async function main(): Promise<void> {
  const tenantId = await bootstrapTenantId();
  const capturedAt = new Date().toISOString();

  const credCache = new Map<string, Record<string, string>>();
  for (const kind of applicableEnrichmentKinds("ip")) {
    credCache.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
  }
  const resolveCredentials = (kind: IntegrationKind) => credCache.get(kind) ?? {};

  const cases: TorCorroborationGuardCase[] = [];

  for (const value of TOR_DEPTH2_IPS) {
    let enrichment;
    try {
      enrichment = await enrichIndicator({
        tenantId,
        indicatorType: "ip" as IndicatorType,
        indicatorValue: value,
        bypassCache: false,
        toolPlanMode: "standard",
        resolveCredentials,
      });
    } catch (e) {
      console.error(`  ${value} enrich threw: ${(e as Error).message} — skipped`);
      continue;
    }

    // Same evidence assembly + oracle-strip the backtest scored (the strip only
    // removes benign/malicious AUTHORITIES — abuse.ch/KEV/toplist/RIOT — never the
    // tor_exit signal, so the ceiling-governing dimension survives intact).
    const built = await buildOracleAnchoredCase(
      { type: "ip", value, disposition: "confirmed_benign", revealingSources: [], labelFeed: "toplist" },
      async () => enrichment,
      capturedAt
    );
    if (!built) {
      console.error(`  ${value} — no scoreable evidence survived, skipped`);
      continue;
    }

    const corr = assessCorroboration(built.evidence, built.sources);
    const depth = ipCorroborationDepth(corr.strongDimensions, corr.moderateDimensions);

    cases.push({
      id: `tor_guard_ip_${value}`,
      indicator: built.indicator,
      evidence: built.evidence,
      sources: built.sources,
      strongDimensions: corr.strongDimensions,
      moderateDimensions: corr.moderateDimensions,
      corroborationDepth: depth,
      observedScore: 0, // filled below at scoredAt
      observedBucket: "low",
    });
  }

  // The guard clock: strictly AFTER the latest evidence assertion, DERIVED FROM
  // the evidence so it can never predate a row (see lib/scoring-fresh-clock.ts).
  // Evidence assertedAt is stamped DURING enrichment (seconds after capturedAt), so
  // scoring at capturedAt would trip computeVerdict's as-of filter (later assertions
  // skipped) and empty the strong rows — the ~314→~49 collapse. Deterministic:
  // derived from the frozen evidence, not wall-clock, floored at capturedAt.
  const scoreClock = freshScoringClock(
    cases.flatMap((c) => c.evidence),
    new Date(capturedAt)
  );
  const scoredAt = scoreClock.toISOString();

  for (const c of cases) {
    // Fail LOUD if the clock predates any active row — the mis-sample bug, caught
    // before a hollow score is frozen into the committed snapshot.
    assertNoFutureDatedEvidence(c.indicator.id, c.evidence, scoreClock);
    const score = computeVerdict(c.indicator, c.evidence, c.sources, scoreClock, {
      scoringScope: "external",
    }).score;
    c.observedScore = score;
    c.observedBucket = actualBucketFromScore(score);
    console.log(
      `  ${c.indicator.value.padEnd(18)} s${c.strongDimensions}/m${c.moderateDimensions} depth=${c.corroborationDepth.toFixed(1)} score=${score.toFixed(0)} (${c.observedBucket})`
    );
  }

  const depth2 = cases.filter((c) => c.corroborationDepth >= 2);
  const overCritical = cases.filter((c) => c.observedScore >= SCORE_FLOOR_CRITICAL);

  // Preserve any manual curationNotes from the committed snapshot — the builder
  // re-enriches live and can't reconstruct them, and blindly overwriting would
  // silently erase a documented transient-miss retention.
  const prior = existsSync(TOR_GUARD_SNAPSHOT_PATH)
    ? (JSON.parse(readFileSync(TOR_GUARD_SNAPSHOT_PATH, "utf8")) as Partial<TorCorroborationGuardSnapshot>)
    : {};
  const priorCases = prior.cases ?? [];
  const priorValues = new Set(priorCases.map((c) => c.indicator.value));
  const nowValues = new Set(cases.map((c) => c.indicator.value));
  const dropped = [...priorValues].filter((v) => !nowValues.has(v));

  const snapshot: TorCorroborationGuardSnapshot = {
    generatedAt: capturedAt,
    capturedAt,
    scoredAt,
    curationNotes: prior.curationNotes ?? [],
    cases,
  };

  writeFileSync(TOR_GUARD_SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2) + "\n");

  console.log(
    `\n  wrote ${cases.length} cases (${depth2.length} at depth>=2) → ${TOR_GUARD_SNAPSHOT_PATH}`
  );
  console.log(
    `  current-engine sanity: ${overCritical.length} reach CRITICAL (must be 0 — the guard's whole point)`
  );
  if (dropped.length > 0) {
    console.error(
      `  WARNING: ${dropped.length} case(s) present in the prior snapshot did NOT survive this run ` +
        `(${dropped.join(", ")}) — likely a transient vendor miss. This run wrote the SHRUNK set. ` +
        `To retain a dropped case, restore it from git and RECORD the retention in "curationNotes" ` +
        `so the observed corpus is not silently narrowed. Do NOT commit a silent drop.`
    );
  }
  if (depth2.length === 0) {
    console.error("  WARNING: no case re-enriched to depth>=2 — cache may have drifted; inspect before committing.");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
