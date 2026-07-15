// Live demo: score 6 real indicators of different malicious levels using live
// vendor enrichment (VirusTotal / AbuseIPDB / GreyNoise / OTX / Shodan), through
// the real enrichIndicator -> claimsToEvidence -> computeVerdict path.
// Run: npx vitest run tests/verdict-live-demo.test.ts
import { writeFileSync } from "node:fs";
import { config } from "dotenv";
config({ path: ".env.local" });

import { describe, it, expect } from "vitest";
import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import { claimsToEvidence, kindFromClaimExternalId } from "@/lib/enrichment/evidence";
import {
  bucketFromScore,
  bucketLabel,
  computeVerdict,
  scoreConfidencePct,
} from "@/lib/scoring";
import { platformEnvCredentialsForKind } from "@/lib/server/tenant-credentials";
import { seedSources } from "@/lib/seed";
import type { Indicator, IndicatorType, Source } from "@/lib/types";

const SOURCES: Record<string, Source> = Object.fromEntries(
  seedSources.map((s) => [s.id, s])
);

// Real, public reference indicators chosen to span the spectrum.
const CASES: { note: string; type: IndicatorType; value: string }[] = [
  { note: "Cloudflare DNS (benign)", type: "ip", value: "1.1.1.1" },
  { note: "Google DNS (benign)", type: "ip", value: "8.8.8.8" },
  { note: "Tor exit node (elevated)", type: "ip", value: "185.220.101.1" },
  { note: "Reported scanner/abuse IP", type: "ip", value: "45.155.205.233" },
  {
    note: "EICAR AV test file",
    type: "hash_sha256",
    value: "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f",
  },
  {
    note: "WannaCry ransomware",
    type: "hash_sha256",
    value: "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa",
  },
];

function makeIndicator(type: IndicatorType, value: string): Indicator {
  return {
    id: `ind_${value.replace(/[^a-z0-9]+/gi, "_")}`,
    type,
    value,
    state: "published",
    createdAt: new Date().toISOString(),
    submittedBy: "demo",
    sensitivity: "TLP:AMBER",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    internalObservationCount: 0,
  };
}

// Live network calls — opt in with RUN_LIVE_ENRICHMENT=1; skipped in CI.
describe.runIf(Boolean(process.env.RUN_LIVE_ENRICHMENT))("live verdict across malicious levels", () => {
  it(
    "scores 6 real indicators from live vendor enrichment, deterministically",
    async () => {
      const rows: Record<string, unknown>[] = [];

      for (const c of CASES) {
        const enrichment = await enrichIndicator({
          tenantId: "demo",
          indicatorType: c.type,
          indicatorValue: c.value,
          resolveCredentials: platformEnvCredentialsForKind,
          bypassCache: true,
        });

        const indicator = makeIndicator(c.type, c.value);
        const evidence = claimsToEvidence(
          enrichment.claims,
          indicator.id,
          (claim) => kindFromClaimExternalId(claim.externalId) ?? "virustotal"
        );

        const now = new Date();
        const v = computeVerdict(indicator, evidence, SOURCES, now, {
          scoringScope: "external",
        });

        // Determinism on REAL data: replay from the pinned params is identical.
        const replay = computeVerdict(indicator, evidence, SOURCES, now, {
          scoringScope: "external",
          params: v.scoringParams,
        });
        expect(replay.score).toBe(v.score);
        expect(JSON.stringify(replay.decomposition)).toBe(
          JSON.stringify(v.decomposition)
        );

        const vendorsHit = enrichment.sources
          .filter((s) => s.claims.length > 0)
          .map((s) => s.kind);

        rows.push({
          indicator: c.value.length > 24 ? c.value.slice(0, 20) + "…" : c.value,
          note: c.note,
          vendors: vendorsHit.join(", ") || "(none responded)",
          claims: enrichment.claims.length,
          score: v.score,
          bucket: bucketLabel(bucketFromScore(v.score)),
          band: `${Math.round(v.uncertaintyLow)}–${Math.round(v.uncertaintyHigh)}`,
          confidence: `${scoreConfidencePct(v)}%`,
        });

        expect(v.score).toBeGreaterThanOrEqual(0);
        expect(v.score).toBeLessThanOrEqual(1000);
      }

      writeFileSync("/tmp/verdict-demo.json", JSON.stringify(rows, null, 2));
      // eslint-disable-next-line no-console
      console.table(rows);
    },
    180_000
  );
});
