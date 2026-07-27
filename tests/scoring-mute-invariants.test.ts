// Invariant sweep — the mute recompute used as a property-based perturbation
// instrument over the WHOLE calibration corpus. For every case we mute each
// source in turn and assert the structural laws the engine must obey.
//
// The central modeling insight (learned from the first discovery run): the raw
// aggregation is monotone, but the benign/clean-consensus/floor layer is a
// REGIME SWITCH, not a linear term. Muting a source can move the verdict across
// a regime boundary (e.g. removing the last dissenting source turns the rest
// into a dominant clean consensus). So monotonicity is asserted WITHIN a regime;
// regime transitions are allowed but must be ENUMERABLE — every one is explained
// by a named assembly-flag flip. A mute that flips a regime nobody enumerated is
// the next defect, and this sweep is where it surfaces.
//
// Laws asserted (zero labels — never asserts a case is "right", only that the
// engine moves in the physically-honest direction under perturbation, so it is
// valid even while the corpus is 0% observed):
//
//   1. Within an UNCHANGED regime, muting a net-suppressing source never RAISES
//      the score and muting a net-malicious source never LOWERS it. Stance is
//      keyed off the source's detection-grade PAYLOAD (what the layer actually
//      reads), not the claim-`signal` label — a `supporting` VT row that carries
//      a clean AV majority is a net suppressor, and classifying it by its label
//      would be the signal-vs-payload bug the first sweep exposed.
//   2. Muting never RAISES completeness (removing evidence can only leave us
//      knowing less) — a hard law that holds in every regime.
//   3. Every regime transition a mute causes is ENUMERABLE: the set of observed
//      `fullRegime → mutedRegime` transitions is pinned. A new, unpinned
//      transition fails the test and must be understood before it is added.
//   4. Any low-confidence flag that CLEARS on a mute does so only through a named
//      regime transition (typically clean-consensus certainty switching on when
//      the dissenting source leaves) — never inside a fixed regime.
//   5. Every multi-band swing (≥2 bands) lands on BENIGN — the only physically-
//      honest large move from removing one source is a floor/ceiling
//      disengaging toward benign, never a leap up into a malicious band.

import { describe, expect, it } from "vitest";
import { buildCalibrationCorpus } from "@/lib/calibration/corpus";
import { CALIBRATION_NOW } from "@/lib/calibration/fixtures";
import { actualBucketFromScore } from "@/lib/calibration/evaluate";
import { recomputeVerdictWithMutedSources } from "@/lib/scoring-source-mute";
import type { Bucket, Evidence, Verdict } from "@/lib/types";

const NOW = new Date(CALIBRATION_NOW);
const BAND_ORDER: Bucket[] = ["benign", "low", "medium", "high", "critical"];
const bandIndex = (b: Bucket) => BAND_ORDER.indexOf(b);

// --- Regime signature -------------------------------------------------------
// The regime is the set of engaged step-change adjustments (floors, ceilings,
// consensus flags). Two verdicts with the same signature are governed by the
// same monotone mapping; a change in signature is a regime transition.
function regimeSignature(v: Verdict): string {
  const a = v.assembly;
  const parts = [
    a.benignConsensusCeiling != null ? "benignFloor" : "",
    a.cleanConsensusCertainty ? "cleanConsensus" : "",
    a.knownInfraCeiling != null ? "knownInfra" : "",
    a.massScannerCeiling != null ? "massScanner" : "",
    a.torExitCeiling != null ? "torExit" : "",
    a.dropperUrlFloor != null ? "dropperFloor" : "",
    a.authoritativeVerdictFloor != null ? "authFloor" : "",
    a.maliciousEvidenceFloor != null ? "malFloor" : "",
    a.ipReputationFloor != null ? "ipRepFloor" : "",
    a.ipCorroboratedFloor != null ? "ipCorrobFloor" : "",
    a.dispositionDampener != null ? "dampener" : "",
  ].filter(Boolean);
  return parts.length ? parts.join("+") : "raw";
}

// --- Payload-based net stance ----------------------------------------------
// The benign/clean-consensus layer keys off detection-grade PAYLOAD, not the
// claim-`signal` label. A source is a net SUPPRESSOR when its rows carry a
// clean detection-grade verdict (a vendor `contradicting`/clean reputation
// row), and net MALICIOUS when it carries malicious detection-grade payload
// with no clean payload. Anything mixed/soft is UNCLASSIFIED — we don't assert
// direction on it, because the layer itself treats it as noise.
type Stance = "malicious" | "suppressor" | "mixed" | "neutral";

const CLEAN_CLAIM = /clean|not\s*bad|0\s*\/\s*\d+|benign|no\s*(reports|detections)/i;
const MALICIOUS_CLAIM = /malicious|abuse|malware|c2|command|phish|botnet|scanner/i;

function payloadStance(evidence: Evidence[], sourceId: string): Stance {
  const rows = evidence.filter((e) => e.sourceId === sourceId);
  let clean = false;
  let malicious = false;
  for (const r of rows) {
    const val = `${r.claimValue ?? ""}`;
    if (r.signal === "contradicting" || CLEAN_CLAIM.test(val)) clean = true;
    if (r.signal === "supporting" && MALICIOUS_CLAIM.test(val)) malicious = true;
  }
  if (clean && malicious) return "mixed";
  if (clean) return "suppressor";
  if (malicious) return "malicious";
  return "neutral";
}

interface SwingRow {
  caseId: string;
  sourceId: string;
  stance: Stance;
  fullScore: number;
  mutedScore: number;
  fullBand: Bucket;
  mutedBand: Bucket;
  swing: number;
  regimeChanged: boolean;
}

const corpus = buildCalibrationCorpus();

// Enumerable regime transitions a mute is ALLOWED to cause. Each entry is a
// `fullRegime → mutedRegime` signature pair observed and understood. A new
// transition not in this set fails invariant #3 and must be triaged first.
const ALLOWED_TRANSITIONS = new Set<string>([
  // Removing the dissenting source turns the remainder into a dominant clean
  // consensus (confidence certainty switches on).
  "raw → cleanConsensus",
  "cleanConsensus → raw",
  // Removing a clean detection-grade source disengages the benign floor, so the
  // soft malicious pull is no longer suppressed.
  "benignFloor → raw",
  "raw → benignFloor",
  "benignFloor → cleanConsensus",
  "cleanConsensus → benignFloor",
  // Removing one of the corroborating reputation dimensions drops the IP floors.
  "ipRepFloor → raw",
  "ipRepFloor → ipCorrobFloor",
  "ipCorrobFloor → raw",
  "raw → ipCorrobFloor",
  // Removing a corroborating dimension disengages the corroborated floor and
  // the remaining evidence collapses to a clean/benign regime.
  "ipCorrobFloor → cleanConsensus",
  "ipCorrobFloor → benignFloor",
  // Removing the sole malicious-evidence dimension disengages the hash floor.
  "malFloor → raw",
  "malFloor → benignFloor",
  "malFloor → cleanConsensus",
  // Disposition dampener drops when the AbuseIPDB row that carried the
  // failed-brute-force disposition is muted.
  "dampener → raw",
  "dampener → cleanConsensus",
  "dampener → benignFloor",
  "ipCorrobFloor+dampener → raw",
  "ipCorrobFloor+dampener → cleanConsensus",
  "ipCorrobFloor+dampener → benignFloor",
]);

describe("mute-invariant sweep over the calibration corpus", () => {
  const swings: SwingRow[] = [];
  const sameRegimeSuppressorLowered: string[] = [];
  const sameRegimeMaliciousRaised: string[] = [];
  const bandSuppressorDroppedBand: string[] = [];
  const bandMaliciousLiftedBand: string[] = [];
  const completenessRaised: string[] = [];
  const flagClearedInFixedRegime: string[] = [];
  const unenumeratedTransitions = new Map<string, string>();
  const bigSwingNotBenign: string[] = [];
  const observedTransitions = new Map<string, number>();

  for (const c of corpus) {
    const sourceIds = [...new Set(c.evidence.map((e) => e.sourceId))];
    for (const sourceId of sourceIds) {
      const stance = payloadStance(c.evidence, sourceId);
      const r = recomputeVerdictWithMutedSources({
        indicator: c.indicator,
        evidence: c.evidence,
        sources: c.sources,
        mutedSourceIds: [sourceId],
        now: NOW,
        options: { scoringScope: c.scope },
      });

      const sigFull = regimeSignature(r.full);
      const sigMuted = regimeSignature(r.muted);
      const regimeChanged = sigFull !== sigMuted;
      const transition = `${sigFull} → ${sigMuted}`;
      if (regimeChanged) {
        observedTransitions.set(
          transition,
          (observedTransitions.get(transition) ?? 0) + 1
        );
      }

      // #3 — every transition must be enumerable.
      if (regimeChanged && !ALLOWED_TRANSITIONS.has(transition)) {
        if (!unenumeratedTransitions.has(transition)) {
          unenumeratedTransitions.set(
            transition,
            `[${transition}] ${c.id}/${sourceId}: ${r.full.score.toFixed(0)}(${actualBucketFromScore(r.full.score)}) → ${r.muted.score.toFixed(0)}(${actualBucketFromScore(r.muted.score)})`
          );
        }
      }

      // #1 — directional monotonicity holds WITHIN an unchanged regime, keyed
      // off payload stance. Removing a SUPPRESSOR (clean detection-grade payload)
      // can only RAISE or hold; removing a MALICIOUS source can only LOWER or
      // hold. The consensus-breadth multiplier is a separate dimension: it scales
      // the malicious evidence delta with how many sources are in the panel, so
      // dropping ANY source (even a clean one) rebalances it. Strict RAW-score
      // monotonicity is therefore asserted only when that multiplier is also
      // unchanged; the breadth-driven sub-band wobble is caught by the band-level
      // law below, which no mute may violate.
      const consMultChanged =
        Math.abs(
          r.full.assembly.sourceConsensusMultiplier -
            r.muted.assembly.sourceConsensusMultiplier
        ) > 1e-9;
      if (!regimeChanged && !consMultChanged) {
        if (stance === "suppressor" && r.muted.score < r.full.score - 1e-9) {
          sameRegimeSuppressorLowered.push(
            `${c.id}/${sourceId}: ${r.full.score} → ${r.muted.score} [${sigFull}]`
          );
        }
        if (stance === "malicious" && r.muted.score > r.full.score + 1e-9) {
          sameRegimeMaliciousRaised.push(
            `${c.id}/${sourceId}: ${r.full.score} → ${r.muted.score} [${sigFull}]`
          );
        }
      }
      // Band-level monotonicity — holds for EVERY same-regime mute regardless of
      // the breadth wobble: a suppressor mute never drops the band, a malicious
      // mute never lifts it.
      if (!regimeChanged) {
        const fb = bandIndex(actualBucketFromScore(r.full.score));
        const mb = bandIndex(actualBucketFromScore(r.muted.score));
        if (stance === "suppressor" && mb < fb) {
          bandSuppressorDroppedBand.push(
            `${c.id}/${sourceId}: ${r.full.score}(${BAND_ORDER[fb]}) → ${r.muted.score}(${BAND_ORDER[mb]}) [${sigFull}]`
          );
        }
        if (stance === "malicious" && mb > fb) {
          bandMaliciousLiftedBand.push(
            `${c.id}/${sourceId}: ${r.full.score}(${BAND_ORDER[fb]}) → ${r.muted.score}(${BAND_ORDER[mb]}) [${sigFull}]`
          );
        }
      }

      // #2 — completeness can only fall (hard law, every regime).
      if (r.muted.completeness > r.full.completeness + 1e-9) {
        completenessRaised.push(
          `${c.id}/${sourceId}: completeness ${r.full.completeness.toFixed(2)} → ${r.muted.completeness.toFixed(2)}`
        );
      }

      // #4 — a low-confidence flag may clear ONLY through a regime transition.
      if (
        r.full.flaggedLowConfidence &&
        !r.muted.flaggedLowConfidence &&
        !regimeChanged
      ) {
        flagClearedInFixedRegime.push(`${c.id}/${sourceId} [${sigFull}]`);
      }

      // #5 — multi-band swings land benign.
      const fullBand = actualBucketFromScore(r.full.score);
      const mutedBand = actualBucketFromScore(r.muted.score);
      const swing = Math.abs(bandIndex(fullBand) - bandIndex(mutedBand));
      if (swing >= 2 && mutedBand !== "benign") {
        bigSwingNotBenign.push(
          `${c.id}/${sourceId}: ${r.full.score}(${fullBand}) → ${r.muted.score}(${mutedBand})`
        );
      }

      swings.push({
        caseId: c.id,
        sourceId,
        stance,
        fullScore: r.full.score,
        mutedScore: r.muted.score,
        fullBand,
        mutedBand,
        swing,
        regimeChanged,
      });
    }
  }

  it("within an unchanged regime and unchanged consensus breadth, muting a suppressor never lowers and muting a malicious source never raises the score", () => {
    expect(sameRegimeSuppressorLowered).toEqual([]);
    expect(sameRegimeMaliciousRaised).toEqual([]);
  });

  it("within an unchanged regime, no mute flips a band the counter-stance way (breadth wobble stays sub-band)", () => {
    expect(bandSuppressorDroppedBand).toEqual([]);
    expect(bandMaliciousLiftedBand).toEqual([]);
  });

  it("muting any source never raises completeness", () => {
    expect(completenessRaised).toEqual([]);
  });

  it("a low-confidence flag only clears through a named regime transition, never in a fixed regime", () => {
    expect(flagClearedInFixedRegime).toEqual([]);
  });

  it("every regime transition a mute causes is enumerable", () => {
    expect([...unenumeratedTransitions.values()]).toEqual([]);
  });

  it("every multi-band swing lands on benign", () => {
    expect(bigSwingNotBenign).toEqual([]);
  });

  it("reports the swing + transition distribution (discovery)", () => {
    const bySwing = new Map<number, number>();
    for (const s of swings) bySwing.set(s.swing, (bySwing.get(s.swing) ?? 0) + 1);
    const dist = [...bySwing.entries()].sort((a, b) => a[0] - b[0]);
    const transitions = [...observedTransitions.entries()].sort(
      (a, b) => b[1] - a[1]
    );

    // eslint-disable-next-line no-console
    console.log(
      "\n[mute-sweep] perturbations:",
      swings.length,
      "\n[mute-sweep] swing distribution (bands→count):",
      JSON.stringify(Object.fromEntries(dist)),
      "\n[mute-sweep] regime transitions (transition→count):\n" +
        transitions.map(([t, n]) => `  ${t}  ×${n}`).join("\n")
    );

    const maxSwing = swings.reduce((m, s) => Math.max(m, s.swing), 0);
    expect(maxSwing).toBeLessThanOrEqual(4);
  });
});
