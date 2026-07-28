/**
 * MEASUREMENT-ONLY. Decision run for the hash marginal-band split:
 *   proposed:  meaningful 8-15% -> 200/investigate ,  strong >=15% -> 500/actionable.
 *
 * Prices the split with the mute primitive (NOT the independence-audit drop that
 * collapses to zero whenever VT is present). For each real fresh MalwareBazaar
 * hash it scores the SAME production-equivalent evidence twice:
 *   - full  : VT + Triage + first-party  (what the engine sees today)
 *   - blind : withoutVt(evidence)         (VT muted -> incremental non-VT signal)
 * and records the VT detection ratio + whether a MALICIOUS detonation dimension
 * is present. The recall cost of downgrading the marginal band == real malware in
 * the 8-15% band that has NO detonation backup (detonation floors to critical, so
 * those are unaffected) AND currently clears ONLY because the marginal band = 500.
 *
 * Cache-warm: run AFTER step2-oracle-mb-hashes over the same N, so enrichment
 * hits the 7-day vendor cache (minimal fresh VT quota). Nothing persisted.
 *
 * Run: node --import tsx scripts/step2-vt-band-decision.ts [N=60]
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env.dev.local") });
config({ path: resolve(process.cwd(), ".env.local") });
config({ path: resolve(process.cwd(), ".env.integrations.local") });

import { enrichIndicator, applicableEnrichmentKinds } from "../lib/enrichment/orchestrator";
import { bootstrapTenantId } from "../lib/persistence/config";
import { resolveServerCredentialsForKind } from "../lib/server/tenant-credentials";
import { loadMalwareBazaarRecent } from "../lib/outcome-ledger/oracle-sources";
import {
  buildOracleAnchoredCase,
  type OracleIocCandidate,
} from "../lib/calibration/build-oracle-anchored-snapshot";
import { computeVerdict, SCORE_FLOOR_MEDIUM, SCORE_FLOOR_HIGH } from "../lib/scoring";
import { VT_SOURCE_ID } from "../lib/calibration/vt-conditioned-metrics";
import { detonationEvidenceGrade } from "../lib/scoring-detonation";
import { parseVtAnalysisStatsFromClaim } from "../lib/vt-reputation";
import type { EnrichmentResult } from "../lib/enrichment/types";
import type { Evidence, IndicatorType, IntegrationKind } from "../lib/types";

const N = Number(process.argv[2] ?? 60);
const INVESTIGATE = SCORE_FLOOR_MEDIUM; // 200
const ACTIONABLE = SCORE_FLOOR_HIGH; // 500
const MEANINGFUL_MIN_RATIO = 0.08;
const STRONG_MIN_RATIO = 0.15;

const withoutVt = (evidence: Evidence[]): Evidence[] =>
  evidence.filter((e) => e.sourceId !== VT_SOURCE_ID);

// Return BOTH numerators. The engine's meaningfulHashDetection/strongHashDetection
// band on flagged = malicious + suspicious (scoring-hash.ts), so `flagged` is the
// axis the thresholds actually fire on. `mal` (malicious-only) is retained to
// quantify the drift between the two — an earlier version of this script banded on
// mal-only, which is NOT the engine's axis and understates every ratio.
function vtRatioOf(
  evidence: Evidence[]
): { mal: number; flagged: number; total: number } | null {
  const rep = evidence.find(
    (e) => e.claimType === "reputation_assertion" && /VirusTotal:/i.test(e.claimValue)
  );
  if (!rep) return null;
  const s = parseVtAnalysisStatsFromClaim(rep.claimValue);
  if (!s) return null;
  const total = s.malicious + s.suspicious + s.harmless + s.undetected;
  return total > 0 ? { mal: s.malicious, flagged: s.malicious + s.suspicious, total } : null;
}

interface Row {
  sha: string;
  vtMal: number | null;
  vtFlagged: number | null; // malicious + suspicious (the engine's numerator)
  vtTotal: number | null;
  ratio: number | null; // ENGINE axis: flagged/total
  malRatio: number | null; // malicious-only axis (the old, wrong axis) — drift check
  band: "none" | "weak" | "meaningful" | "strong"; // on the engine axis
  malBand: "none" | "weak" | "meaningful" | "strong"; // on the malicious-only axis
  detonation: boolean; // MALICIOUS detonation dimension present
  full: number;
  blind: number;
}

function bandOf(flagged: number, total: number): Row["band"] {
  if (flagged === 0 || total === 0) return "none";
  const ratio = flagged / total;
  return ratio >= STRONG_MIN_RATIO
    ? "strong"
    : ratio >= MEANINGFUL_MIN_RATIO
      ? "meaningful"
      : "weak";
}

async function main() {
  const tenantId = bootstrapTenantId();
  const mb = await loadMalwareBazaarRecent(fetch);
  const hashes = [...mb].slice(0, N);
  console.log(`MalwareBazaar recent: ${mb.size} hashes · pricing band-split over first ${hashes.length}\n`);

  const credCache = new Map<IntegrationKind, Record<string, string>>();
  for (const kind of applicableEnrichmentKinds("hash_sha256")) {
    credCache.set(kind, await resolveServerCredentialsForKind(tenantId, kind, []));
  }
  const resolveCredentials = (kind: IntegrationKind) => credCache.get(kind) ?? {};

  const now = new Date();
  const capturedAt = now.toISOString();
  const rows: Row[] = [];

  for (const sha256 of hashes) {
    let enrichment: EnrichmentResult;
    try {
      enrichment = await enrichIndicator({
        tenantId,
        indicatorType: "hash_sha256",
        indicatorValue: sha256,
        bypassCache: false,
        toolPlanMode: "standard",
        resolveCredentials,
      });
    } catch (err) {
      console.log(`  ${sha256.slice(0, 12)} enrich threw: ${(err as Error).message}`);
      continue;
    }

    const candidate: OracleIocCandidate = {
      type: "hash_sha256" as IndicatorType,
      value: sha256,
      disposition: "confirmed_malicious",
      revealingSources: ["src_abuse_ch"],
      labelFeed: "malwarebazaar",
    };
    const built = await buildOracleAnchoredCase(candidate, async () => enrichment, capturedAt);
    if (!built) continue;

    const scoreNow = new Date();
    const full = computeVerdict(built.indicator, built.evidence, built.sources, scoreNow, {
      scoringScope: "external",
    }).score;
    const blind = computeVerdict(built.indicator, withoutVt(built.evidence), built.sources, scoreNow, {
      scoringScope: "external",
    }).score;

    const vt = vtRatioOf(built.evidence);
    // ENGINE axis: flagged (malicious+suspicious) / total. malicious-only kept for drift.
    const ratio = vt ? vt.flagged / vt.total : null;
    const malRatio = vt ? vt.mal / vt.total : null;
    const band: Row["band"] = vt ? bandOf(vt.flagged, vt.total) : "none";
    const malBand: Row["band"] = vt ? bandOf(vt.mal, vt.total) : "none";
    const detonation = detonationEvidenceGrade("hash_sha256", built.evidence) === "malicious";

    rows.push({
      sha: sha256,
      vtMal: vt?.mal ?? null,
      vtFlagged: vt?.flagged ?? null,
      vtTotal: vt?.total ?? null,
      ratio,
      malRatio,
      band,
      malBand,
      detonation,
      full,
      blind,
    });

    const moved = band !== malBand ? ` MOVED ${malBand}->${band}` : "";
    console.log(
      `  ${sha256.slice(0, 12)} vt=${vt ? `${vt.flagged}/${vt.total} (${(ratio! * 100).toFixed(0)}%) [mal ${vt.mal} = ${(malRatio! * 100).toFixed(0)}%]` : "n/a"} ` +
        `band=${band.padEnd(10)} det=${detonation ? "MAL" : "-"} full=${String(full).padStart(4)} blind=${String(blind).padStart(4)}${moved}`
    );
  }

  const n = rows.length;
  const pct = (x: number, d: number) => (d === 0 ? "—" : `${((x / d) * 100).toFixed(0)}%`);
  const caught = (rs: Row[], key: "full" | "blind", bar: number) => rs.filter((r) => r[key] >= bar).length;

  console.log(`\n================ BAND-SPLIT DECISION (${n} fresh MB hashes) ================`);
  console.log(`\nRECALL (full evidence, VT in):`);
  console.log(`  investigate >=200 : ${caught(rows, "full", INVESTIGATE)}/${n} (${pct(caught(rows, "full", INVESTIGATE), n)})`);
  console.log(`  actionable  >=500 : ${caught(rows, "full", ACTIONABLE)}/${n} (${pct(caught(rows, "full", ACTIONABLE), n)})`);
  console.log(`\nRECALL | VT-BLIND (VT muted -> non-VT / detonation signal only):`);
  console.log(`  investigate >=200 : ${caught(rows, "blind", INVESTIGATE)}/${n} (${pct(caught(rows, "blind", INVESTIGATE), n)})`);
  console.log(`  actionable  >=500 : ${caught(rows, "blind", ACTIONABLE)}/${n} (${pct(caught(rows, "blind", ACTIONABLE), n)})`);

  const detCount = rows.filter((r) => r.detonation).length;
  console.log(`\nDETONATION CO-OCCURRENCE (malicious Triage dim alongside VT):`);
  console.log(`  ${detCount}/${n} (${pct(detCount, n)})`);

  console.log(`\nVT DETECTION-RATIO DISTRIBUTION (ENGINE axis: flagged = malicious+suspicious):`);
  for (const b of ["none", "weak", "strong", "meaningful"] as const) {
    const rs = rows.filter((r) => r.band === b);
    const withDet = rs.filter((r) => r.detonation).length;
    const label =
      b === "none" ? "0% (VT clean/absent)"
      : b === "weak" ? "<8%   (below meaningful)"
      : b === "meaningful" ? "8-15% (MARGINAL band)"
      : ">=15% (strong band)";
    console.log(`  ${label.padEnd(24)} : ${rs.length.toString().padStart(2)}  (${withDet} have detonation backup)`);
  }

  // NUMERATOR RECONCILIATION: the article's band distribution was measured on a
  // malicious-only axis; the engine bands on malicious+suspicious. Combined >= mal
  // always, so every sample's ratio can only rise. Report what MOVED band under the
  // correct (engine) axis, and whether the "empty 8-15% band" claim survives it.
  const movedRows = rows.filter((r) => r.band !== r.malBand);
  console.log(`\nNUMERATOR RECONCILIATION (malicious-only axis -> engine flagged axis):`);
  console.log(`  samples that CHANGED band under the correct axis : ${movedRows.length}/${n}`);
  for (const r of movedRows) {
    console.log(
      `    ${r.sha.slice(0, 12)} ${r.malBand}(${(r.malRatio! * 100).toFixed(0)}% mal) -> ${r.band}(${(r.ratio! * 100).toFixed(0)}% flagged)  det=${r.detonation ? "MAL" : "-"} full=${r.full}`
    );
  }
  // Two claims from the article, re-checked on the engine axis:
  const marginalOnEngine = rows.filter((r) => r.band === "meaningful");
  const marginalNoDetBackup = marginalOnEngine.filter((r) => !r.detonation);
  const weakMisses = rows.filter((r) => r.band === "weak"); // still-<8% on engine axis = genuine misses
  const weakThatWereWeak = rows.filter((r) => r.malBand === "weak");
  const weakNowFlagged = weakThatWereWeak.filter((r) => r.band !== "weak");
  console.log(`\n  EMPTY-BAND CLAIM on engine axis:`);
  console.log(`    in 8-15% MARGINAL band (engine axis)          : ${marginalOnEngine.length}  (${marginalNoDetBackup.length} without detonation backup)`);
  console.log(`  MISS RE-CHECK (the <8% "misses"):`);
  console.log(`    were <8% on malicious-only axis              : ${weakThatWereWeak.length}`);
  console.log(`    ...of those NOW >=8% on engine axis (flagged): ${weakNowFlagged.length}  <- no longer misses; engine would flag`);
  console.log(`    still genuinely <8% on engine axis (misses)  : ${weakMisses.length}`);

  // The population the band-split would downgrade actionable->investigate:
  // in the marginal 8-15% band AND no detonation backup AND currently actionable.
  const marginalNoDet = rows.filter((r) => r.band === "meaningful" && !r.detonation);
  const marginalNoDetActionable = marginalNoDet.filter((r) => r.full >= ACTIONABLE);
  console.log(`\nBAND-SPLIT RECALL COST (marginal 8-15%, no detonation backup):`);
  console.log(`  in marginal band, no detonation      : ${marginalNoDet.length}`);
  console.log(`  ...of those currently actionable>=500: ${marginalNoDetActionable.length}  <- would drop to investigate(200)`);
  console.log(`  ...would fall BELOW investigate(200)  : 0 (split floor is 200, not a drop below the flag bar)`);
  console.log(`\n  Interpretation: investigate-recall is UNCHANGED by the split (floor=200).`);
  console.log(`  Actionable-recall cost = the ${marginalNoDetActionable.length} case(s) above, i.e. real malware whose`);
  console.log(`  ONLY actionable signal was a marginal VT consensus with no second dimension.`);
  console.log(`\n========================================================================\n`);
}

main().catch((e) => { console.error(e); process.exit(1); });
