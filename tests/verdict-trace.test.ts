// Trace WHY the two hashes scored differently: dump raw vendor claims + the full
// verdict decomposition/assembly for EICAR (scored Critical) vs WannaCry (Medium).
import { writeFileSync } from "node:fs";
import { config } from "dotenv";
config({ path: ".env.local" });

import { describe, it } from "vitest";
import { enrichIndicator } from "@/lib/enrichment/orchestrator";
import { claimsToEvidence, kindFromClaimExternalId } from "@/lib/enrichment/evidence";
import { computeVerdict } from "@/lib/scoring";
import { platformEnvCredentialsForKind } from "@/lib/server/tenant-credentials";
import { seedSources } from "@/lib/seed";
import type { Indicator, IndicatorType, Source } from "@/lib/types";

const SOURCES: Record<string, Source> = Object.fromEntries(
  seedSources.map((s) => [s.id, s])
);

const HASHES: { note: string; type: IndicatorType; value: string }[] = [
  { note: "EICAR", type: "hash_sha256", value: "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f" },
  { note: "WannaCry", type: "hash_sha256", value: "ed01ebfbc9eb5bbea545af4d01bf5f1071661840480439c6e5babe8e080e41aa" },
  { note: "Tor exit node", type: "ip", value: "185.220.101.1" },
  { note: "Reported scanner/abuse IP", type: "ip", value: "45.155.205.233" },
];

function makeIndicator(type: IndicatorType, value: string): Indicator {
  return {
    id: `ind_${value.slice(0, 16)}`,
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
describe.runIf(Boolean(process.env.RUN_LIVE_ENRICHMENT))("hash score trace", () => {
  it("dumps claims + decomposition for both hashes", async () => {
    const out: Record<string, unknown> = {};
    for (const h of HASHES) {
      const enrichment = await enrichIndicator({
        tenantId: "demo",
        indicatorType: h.type,
        indicatorValue: h.value,
        resolveCredentials: platformEnvCredentialsForKind,
        bypassCache: true,
      });
      const indicator = makeIndicator(h.type, h.value);
      const evidence = claimsToEvidence(
        enrichment.claims,
        indicator.id,
        (c) => kindFromClaimExternalId(c.externalId) ?? "virustotal"
      );
      const v = computeVerdict(indicator, evidence, SOURCES, new Date(), {
        scoringScope: "external",
      });
      out[h.note] = {
        score: v.score,
        claims: enrichment.claims.map((c) => ({
          claimType: c.claimType,
          signal: c.signal,
          conf: c.sourceConfidence,
          externalId: c.externalId,
          summary: c.claimSummary,
        })),
        assembly: v.assembly,
        decomposition: v.decomposition.map((f) => ({
          claimType: f.claimType,
          sourceId: f.sourceId,
          contribution: Math.round(f.contribution * 100) / 100,
          weight: f.weight,
          recency: Math.round(f.recencyMultiplier * 100) / 100,
          explanation: f.explanation,
        })),
      };
    }
    writeFileSync("/tmp/verdict-trace.json", JSON.stringify(out, null, 2));
  }, 120_000);
});
