/**
 * VT DETECTION-COUNT SENSITIVITY — the mute primitive run in reverse.
 *
 * The benign arms (39 + 22 hashes, 0 FPs at both bars) established a real but
 * NARROW finding: there is no naturally-occurring false positive in current
 * mainstream or dual-use software, because every path to a hash false positive
 * in this engine runs through VT detection count, and the heaviest AV consensus
 * sourceable on legitimate software was 3/69 (4.3%) — below the 15% strong-band
 * cutoff, so it could never cross. That's arithmetic, not measurement.
 *
 * This probe measures the thing the sampling couldn't: it takes ONE real
 * known-good hash with its REAL VirusTotal evidence, holds everything else
 * identical, and synthetically varies ONLY the malicious detection count. It
 * re-derives the reputation signal + sourceConfidence through the SAME resolver
 * the enrichment path uses (resolveVtReputationSignal), so each variant is a
 * faithful "what if this exact file had drawn k/T detections" — not a fabricated
 * indicator. Then it recomputes the verdict (external scope, one shared `now`,
 * pinned options) and reports where the score crosses the investigate (≥200) and
 * actionable (≥500) bars, on evidence otherwise identical to a known-good file.
 *
 * This answers the question the lone-detection gate probe couldn't: not "does a
 * lone detection cross the bar" (confirmed: no, up to 3/69) but "what detection
 * count DOES cross it, with no other malicious evidence present" — a defect (or
 * its absence) stateable exactly, without hunting for a sample that exhibits it.
 *
 * Pure + deterministic: one VT lookup for the base evidence, then all sweep
 * points are in-memory recomputes. Nothing is persisted; the indicator id is
 * `sensitivity_<hash>` and the evidence is clearly synthetic.
 *
 * Run:  node --env-file=.env.local --import tsx scripts/vt-detection-sensitivity.ts [sha256]
 *       Defaults to Sysinternals procdump.exe (authenticode-verified known-good,
 *       real VT record 0/70). Pass any of the 61 benign hashes to sweep it.
 * Env:  VIRUSTOTAL_API_KEY (required — one lookup).
 */

import { fetchVirusTotalEnrichment } from "../lib/connectors/virustotal-enrichment";
import { claimsToEvidence, kindFromClaimExternalId } from "../lib/enrichment/evidence";
import { canonicalizeIndicator } from "../lib/indicator-normalize";
import { computeVerdict, scoreConfidencePct } from "../lib/scoring";
import { seedSources } from "../lib/seed";
import {
  parseVtAnalysisStatsFromClaim,
  resolveVtReputationSignal,
  getVtStrongMaliciousRatio,
} from "../lib/vt-reputation";
import {
  THRESHOLD_INVESTIGATE,
  THRESHOLD_ACTIONABLE,
} from "../lib/calibration/vt-conditioned-metrics";
import type { Evidence, IntegrationKind, Source } from "../lib/types";
import type { NormalizedClaim } from "../lib/connectors/types";

const DEFAULT_HASH =
  "264e7ab0e27dc1545e70d14c9db8c11d1e402d7e4e2863ebf66964fee6644f1c"; // Sysinternals procdump.exe

const SOURCES: Record<string, Source> = Object.fromEntries(
  seedSources.map((s) => [s.id, s])
);
const NOW = new Date();

const kindForClaim = (claim: NormalizedClaim): IntegrationKind =>
  kindFromClaimExternalId(claim.externalId) ?? "virustotal";

function indicatorFor(sha256: string) {
  return canonicalizeIndicator({
    id: `sensitivity_${sha256}`,
    type: "hash_sha256",
    value: sha256,
    state: "provisional",
    createdAt: NOW.toISOString(),
    submittedBy: "sensitivity-probe",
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

/**
 * Return a copy of the evidence set with ONLY the VirusTotal reputation row's
 * malicious count set to `k`, out of the file's REAL total engine count. Total
 * and harmless are held fixed (the extra detections come out of the undetected
 * pool); signal + sourceConfidence are re-derived through the production
 * resolver so the variant is exactly what enrichment would have emitted for k/T.
 */
function withMaliciousCount(
  evidence: Evidence[],
  base: { total: number; harmless: number; suspicious: number },
  k: number
): Evidence[] {
  return evidence.map((ev) => {
    if (ev.claimType !== "reputation_assertion" || !/VirusTotal:/i.test(ev.claimValue)) {
      return ev;
    }
    const harmless = base.harmless;
    const suspicious = base.suspicious;
    const undetected = Math.max(0, base.total - k - suspicious - harmless);
    const resolution = resolveVtReputationSignal({
      malicious: k,
      suspicious,
      harmless,
      undetected,
    });
    return {
      ...ev,
      claimValue: `VirusTotal: ${k} malicious · ${suspicious} suspicious · ${harmless} harmless (${base.total} engines)`,
      signal: resolution.signal,
      sourceConfidence: resolution.sourceConfidence,
    };
  });
}

async function main() {
  const apiKey = process.env.VIRUSTOTAL_API_KEY;
  if (!apiKey) {
    console.error("VIRUSTOTAL_API_KEY not set — aborting (one lookup for base evidence).");
    process.exit(1);
  }
  const sha256 = (process.argv[2] ?? DEFAULT_HASH).toLowerCase();

  const bundle = await fetchVirusTotalEnrichment(sha256, {
    apiKey,
    enrichmentDepth: "reputation",
  });
  if (bundle.claims.length === 0) {
    console.error(`VT returned no claims for ${sha256} (404 / no stats) — pick a covered hash.`);
    process.exit(1);
  }
  const evidence = claimsToEvidence(bundle.claims, `sensitivity_${sha256}`, kindForClaim);
  const rep = bundle.claims.find((c) => c.claimType === "reputation_assertion");
  if (!rep) {
    console.error("No reputation_assertion claim — cannot sweep.");
    process.exit(1);
  }
  const baseStats = parseVtAnalysisStatsFromClaim(rep.claimSummary);
  if (!baseStats) {
    console.error(`Could not parse base stats from: ${rep.claimSummary}`);
    process.exit(1);
  }
  const total = baseStats.malicious + baseStats.suspicious + baseStats.harmless + baseStats.undetected;
  const base = { total, harmless: baseStats.harmless, suspicious: baseStats.suspicious };

  const strongRatio = getVtStrongMaliciousRatio();
  const meaningfulMinEngines = 3;
  const meaningfulMinRatio = 0.08;
  const meaningfulEngineBar = Math.max(
    meaningfulMinEngines,
    Math.ceil(meaningfulMinRatio * total)
  );
  const strongEngineBar = Math.ceil(strongRatio * total);

  const indicator = indicatorFor(sha256);
  const otherClaims = bundle.claims.filter((c) => c.claimType !== "reputation_assertion");

  console.log(`\nVT DETECTION-COUNT SENSITIVITY — mute primitive in reverse`);
  console.log(`base hash: ${sha256}`);
  console.log(
    `real VT record: ${baseStats.malicious} malicious · ${baseStats.suspicious} suspicious · ${baseStats.harmless} harmless · ${baseStats.undetected} undetected (${total} engines)`
  );
  console.log(`other real claims held fixed: ${otherClaims.length} (${otherClaims.map((c) => c.claimType).join(", ") || "none"})`);
  console.log(`bars: investigate≥${THRESHOLD_INVESTIGATE}  actionable≥${THRESHOLD_ACTIONABLE}`);
  console.log(
    `band bars (engines/${total}): meaningful≥${meaningfulEngineBar} (≥3 & ≥8%)  strong≥${strongEngineBar} (≥${(strongRatio * 100).toFixed(0)}%)\n`
  );

  const sweep: number[] = [];
  for (let k = 0; k <= Math.min(total, 30); k++) sweep.push(k);
  // Add a few high anchors to show the ceiling behavior.
  for (const k of [Math.ceil(total * 0.5), Math.ceil(total * 0.75), total]) {
    if (!sweep.includes(k) && k <= total) sweep.push(k);
  }
  sweep.sort((a, b) => a - b);

  let firstInvestigate: number | null = null;
  let firstActionable: number | null = null;

  console.log("   k/T     ratio   band        signal        srcConf  score  confPct  flags");
  for (const k of sweep) {
    const variant = withMaliciousCount(evidence, base, k);
    const verdict = computeVerdict(indicator, variant, SOURCES, NOW, {
      scoringScope: "external",
    });
    const ratio = k / total;
    const band =
      k === 0 ? "clean" : ratio >= strongRatio ? "strong" : k >= meaningfulEngineBar ? "meaningful" : "weak";
    const repEv = variant.find((e) => e.claimType === "reputation_assertion")!;
    const confPct = scoreConfidencePct(verdict);
    const flags = [
      verdict.score >= THRESHOLD_INVESTIGATE ? "INVESTIGATE" : "",
      verdict.score >= THRESHOLD_ACTIONABLE ? "ACTIONABLE" : "",
    ].filter(Boolean).join(" ");
    if (firstInvestigate === null && verdict.score >= THRESHOLD_INVESTIGATE) firstInvestigate = k;
    if (firstActionable === null && verdict.score >= THRESHOLD_ACTIONABLE) firstActionable = k;
    console.log(
      `   ${String(k).padStart(2)}/${total}  ${(ratio * 100).toFixed(1).padStart(5)}%  ${band.padEnd(10)}  ${String(repEv.signal).padEnd(12)}  ${repEv.sourceConfidence.toFixed(2)}     ${String(verdict.score).padStart(4)}   ${String(confPct).padStart(3)}%    ${flags}`
    );
  }

  console.log("\n════════════════════ CROSSING POINTS ════════════════════");
  console.log(
    `   investigate (≥${THRESHOLD_INVESTIGATE}) first crossed at : ${firstInvestigate === null ? "NEVER (no count 0-" + total + " crosses)" : `${firstInvestigate}/${total} (${((firstInvestigate / total) * 100).toFixed(1)}%)`}`
  );
  console.log(
    `   actionable  (≥${THRESHOLD_ACTIONABLE}) first crossed at : ${firstActionable === null ? "NEVER (no count 0-" + total + " crosses)" : `${firstActionable}/${total} (${((firstActionable / total) * 100).toFixed(1)}%)`}`
  );
  console.log("\n   Interpretation: this is a LONE VT dimension (no sandbox detonation,");
  console.log("   no second corroborating source) on evidence otherwise identical to a");
  console.log("   known-good file. Where it crosses — or that it never does — is the");
  console.log("   precision boundary the benign sampling could not reach.");
  console.log("\n══════════════════════════════════════════════════════════\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
