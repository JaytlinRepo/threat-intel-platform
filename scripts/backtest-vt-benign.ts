/**
 * VT-only BENIGN backtest — arm 1 of 2 (precision floor on mainstream known-good).
 *
 * Reads the pinned official-publisher manifest (lib/calibration/vt-conditioned-
 * benign.manifest.json — 39 real SHA256s from vendors' own signed checksum files),
 * enriches EACH hash through VirusTotal ONLY (no Triage / no abuse.ch — this is a
 * ~39-lookup VT-quota pass), converts the VT claims to evidence, scores each under
 * the SAME external-scope engine the oracle track uses, and reports:
 *
 *   1. FALSE-POSITIVE RATE at both bars (≥200 investigate, ≥500 actionable) via the
 *      real instrument (computeVtConditionedMetrics over a confirmed_benign fixture).
 *   2. ABSTENTION vs TRUE-NEGATIVE — how many hashes land at ZERO EVIDENCE (VT
 *      returned nothing / 404: silence) vs ZERO SCORE (VT returned stats and the
 *      engine judged benign: an actual true negative / contradicting evidence).
 *      Separating silence from judgment is the point — a clean FP rate built on
 *      abstention proves nothing.
 *   3. LONE-DETECTION GATE PROBE — per-hash VT detection ratio vs resulting score.
 *      A lone 1/70 or 2/70 on known-good software MUST stay below the investigate
 *      bar by construction (the 2-strong-dimension corroboration gate). Any hash
 *      with malicious ≤ 2 that scores ≥200 is a gate failure and is called out.
 *
 * This is arm 1 (the EASY case: mainstream well-signed software). A precision CLAIM
 * needs arm 2 — ~20 riskware-adjacent hashes (Nmap, Wireshark, PsExec/Sysinternals,
 * packed/protected binaries, days-old samples) — before it means anything.
 *
 * Run:  node --env-file=.env.local --import tsx scripts/backtest-vt-benign.ts [manifest.json]
 *       Defaults to arm 1 (vt-conditioned-benign.manifest.json); pass a second
 *       manifest (arm 2: riskware-adjacent) to score that stratum instead.
 * Env:  VIRUSTOTAL_API_KEY (required), VT_DELAY_MS (default 16000 — free-tier is
 *       4 lookups/min; lower it if the key is a premium tier).
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { fetchVirusTotalEnrichment } from "../lib/connectors/virustotal-enrichment";
import { claimsToEvidence, kindFromClaimExternalId } from "../lib/enrichment/evidence";
import { canonicalizeIndicator } from "../lib/indicator-normalize";
import { computeVerdict } from "../lib/scoring";
import { seedSources } from "../lib/seed";
import {
  computeVtConditionedMetrics,
  THRESHOLD_INVESTIGATE,
  THRESHOLD_ACTIONABLE,
  type VtConditionedFixture,
  type VtConditionedFixtureCase,
} from "../lib/calibration/vt-conditioned-metrics";
import type { Evidence, IntegrationKind, Source } from "../lib/types";
import type { NormalizedClaim } from "../lib/connectors/types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST = path.resolve(
  __dirname,
  "../lib/calibration/vt-conditioned-benign.manifest.json"
);
/** Optional CLI arg selects the arm's manifest; defaults to arm 1. */
const MANIFEST_PATH = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : DEFAULT_MANIFEST;

interface BenignSample {
  sha256: string;
  vendor: string;
  fileName: string;
  circl: string;
  citation: string;
}
interface BenignManifest {
  basis: string;
  oracleDisposition: "confirmed_benign";
  revealingSources: string[];
  count: number;
  /** 1 = mainstream known-good, 2 = riskware-adjacent dual-use. Cosmetic label only. */
  arm?: number;
  samples: BenignSample[];
}

const SOURCES: Record<string, Source> = Object.fromEntries(
  seedSources.map((s) => [s.id, s])
);
const NOW = new Date();

const kindForClaim = (claim: NormalizedClaim): IntegrationKind =>
  kindFromClaimExternalId(claim.externalId) ?? "virustotal";

/** Parse "VirusTotal: M malicious · S suspicious · H harmless (N engines)". */
function detectionRatioFromClaims(
  claims: NormalizedClaim[]
): { malicious: number; total: number } | null {
  const rep = claims.find((c) => c.claimType === "reputation_assertion");
  if (!rep) return null;
  const m = /(\d+)\s+malicious.*?\((\d+)\s+engines\)/.exec(rep.claimSummary);
  if (!m) return null;
  return { malicious: Number(m[1]), total: Number(m[2]) };
}

function indicatorFor(sha256: string) {
  return canonicalizeIndicator({
    id: `benign_${sha256}`,
    type: "hash_sha256",
    value: sha256,
    state: "provisional",
    createdAt: NOW.toISOString(),
    submittedBy: "backtest",
    sensitivity: "TLP:CLEAR",
    activityClass: "unknown",
    tags: [],
    threatGroupIds: [],
    campaignIds: [],
    internalObservation: false,
    isMassScanner: false,
    mitreTechniques: [],
  });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface PerHash {
  fileName: string;
  vendor: string;
  claimCount: number;
  malicious: number | null;
  total: number | null;
  score: number;
  flaggedInvestigate: boolean;
  flaggedActionable: boolean;
  /** VT returned nothing at all (404 / no file / no stats) → abstention. */
  abstained: boolean;
}

async function enrichOne(
  apiKey: string,
  sample: BenignSample
): Promise<{ claims: NormalizedClaim[]; evidence: Evidence[] }> {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const bundle = await fetchVirusTotalEnrichment(sample.sha256, {
        apiKey,
        enrichmentDepth: "reputation",
      });
      const evidence = claimsToEvidence(
        bundle.claims,
        `benign_${sample.sha256}`,
        kindForClaim
      );
      return { claims: bundle.claims, evidence };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRate = /429|quota|rate/i.test(msg);
      if (isRate && attempt < maxAttempts) {
        console.warn(`  ! rate-limited on ${sample.fileName}; backing off 60s`);
        await sleep(60_000);
        continue;
      }
      throw err;
    }
  }
  throw new Error("unreachable");
}

async function main() {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) {
    console.error("VIRUSTOTAL_API_KEY not set — aborting (this pass spends VT quota).");
    process.exit(1);
  }
  const delayMs = Number(process.env.VT_DELAY_MS ?? 16_000);

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as BenignManifest;
  console.log(
    `\nVT-only benign backtest · arm ${manifest.arm ?? 1}/2 · ${manifest.count} hashes · basis=${manifest.basis}`
  );
  console.log(`bars: investigate≥${THRESHOLD_INVESTIGATE}  actionable≥${THRESHOLD_ACTIONABLE}`);
  console.log(`spacing: ${delayMs}ms between VT lookups\n`);

  const cases: VtConditionedFixtureCase[] = [];
  const perHash: PerHash[] = [];

  for (let i = 0; i < manifest.samples.length; i++) {
    const sample = manifest.samples[i];
    const { claims, evidence } = await enrichOne(apiKey, sample);

    const indicator = indicatorFor(sample.sha256);
    const score = computeVerdict(indicator, evidence, SOURCES, NOW, {
      scoringScope: "external",
    }).score;

    const ratio = detectionRatioFromClaims(claims);
    const abstained = claims.length === 0;
    const row: PerHash = {
      fileName: sample.fileName,
      vendor: sample.vendor,
      claimCount: claims.length,
      malicious: ratio?.malicious ?? null,
      total: ratio?.total ?? null,
      score,
      flaggedInvestigate: score >= THRESHOLD_INVESTIGATE,
      flaggedActionable: score >= THRESHOLD_ACTIONABLE,
      abstained,
    };
    perHash.push(row);

    cases.push({
      id: `benign_${sample.sha256}`,
      indicator,
      evidence,
      sources: SOURCES,
      oracleDisposition: "confirmed_benign",
      revealingSources: manifest.revealingSources,
      capturedAt: NOW.toISOString(),
      oracleFirstSeen: NOW.toISOString(),
      family: sample.vendor,
      vtCoverageAtSampling: "blind",
      stratum: "benign_known_good",
    });

    const vt = ratio ? `${ratio.malicious}/${ratio.total}` : abstained ? "—(404)" : "no-stats";
    const flag = row.flaggedInvestigate ? "  <<< FLAGGED" : "";
    console.log(
      `  [${String(i + 1).padStart(2)}/${manifest.count}] ${vt.padStart(7)}  score=${String(score).padStart(4)}  ${sample.vendor}/${sample.fileName}${flag}`
    );

    if (i < manifest.samples.length - 1 && delayMs > 0) await sleep(delayMs);
  }

  // ---- 1. FALSE-POSITIVE RATE via the real instrument -----------------------
  const fixture: VtConditionedFixture = { generatedAt: NOW.toISOString(), cases };
  const metrics = computeVtConditionedMetrics(fixture, NOW);
  const b = metrics.benign;

  // ---- 2. ABSTENTION vs TRUE-NEGATIVE ---------------------------------------
  const abstained = perHash.filter((h) => h.abstained).length;
  const withStats = perHash.filter((h) => h.malicious !== null);
  const vtClean = withStats.filter((h) => h.malicious === 0).length;
  const vtNonZero = withStats.filter((h) => (h.malicious ?? 0) > 0);
  const trueNegatives = perHash.filter((h) => !h.abstained && !h.flaggedInvestigate).length;

  // ---- 3. LONE-DETECTION GATE PROBE -----------------------------------------
  const lone = perHash.filter((h) => (h.malicious ?? 0) >= 1 && (h.malicious ?? 0) <= 2);
  const gateFailures = lone.filter((h) => h.flaggedInvestigate);
  const maxScoreLone = lone.length ? Math.max(...lone.map((h) => h.score)) : null;

  console.log("\n════════════════════ RESULTS ════════════════════");
  console.log("\n1. FALSE-POSITIVE RATE (precision floor, arm 1/2 · easy case)");
  console.log(`   benign hashes scored     : ${b.benign}`);
  console.log(`   flagged ≥${THRESHOLD_INVESTIGATE} (investigate): ${b.flaggedInvestigate}  → FP rate ${fmtRate(b.falsePositiveRateInvestigate)}`);
  console.log(`   flagged ≥${THRESHOLD_ACTIONABLE} (actionable) : ${b.flaggedActionable}  → FP rate ${fmtRate(b.falsePositiveRateActionable)}`);

  console.log("\n2. SILENCE vs JUDGMENT (abstention ≠ true negative)");
  console.log(`   zero-evidence (VT 404 / no stats · abstained) : ${abstained}`);
  console.log(`   VT returned stats                             : ${withStats.length}`);
  console.log(`     of which VT-clean (0 malicious)             : ${vtClean}`);
  console.log(`     of which VT ≥1 malicious                    : ${vtNonZero.length}`);
  console.log(`   TRUE NEGATIVES (had evidence, scored <${THRESHOLD_INVESTIGATE})  : ${trueNegatives}`);

  console.log("\n3. LONE-DETECTION GATE PROBE (1-2/70 must NOT cross the bar)");
  console.log(`   hashes with VT malicious ∈ {1,2} : ${lone.length}`);
  if (lone.length) {
    for (const h of lone) {
      console.log(`     ${h.malicious}/${h.total}  score=${h.score}  ${h.vendor}/${h.fileName}`);
    }
    console.log(`   max score among lone-detection hashes : ${maxScoreLone} (bar ${THRESHOLD_INVESTIGATE})`);
  }
  console.log(
    gateFailures.length === 0
      ? `   ✓ no lone 1-2/70 detection lifted a known-good file over ≥${THRESHOLD_INVESTIGATE}`
      : `   ✗ GATE FAILURE: ${gateFailures.length} lone-detection hash(es) crossed ≥${THRESHOLD_INVESTIGATE}`
  );

  if (metrics.coverageDrift.length) {
    console.log(`\n   coverage drift (VT flags a "benign" file): ${metrics.coverageDrift.length}`);
  }
  console.log("\n══════════════════════════════════════════════════\n");
}

function fmtRate(r: number | null): string {
  return r === null ? "n/a" : `${(r * 100).toFixed(1)}%`;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
