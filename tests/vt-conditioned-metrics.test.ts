// Deterministic guard for the VT-conditioned measurement instrument. No network,
// no LLM — synthetic cases drive the real scoring engine so the test validates the
// INSTRUMENT's logic (VT partition, VT-mute isolation, dual-threshold crossings,
// benign false-positive arm, as-of lead-time-vs-VT sweep, null semantics,
// coverage-drift detection), NOT the scoring calibration itself.
//
// The four things this instrument keeps separate:
//   • recall | VT-blind        — value proposition (full verdict; VT adds nothing)
//   • incremental | VT-flag     — recall after muting VT (independent detection?)
//   • false-positive rate       — precision over a known-good arm (the 2nd question)
//   • lead time vs VirusTotal   — VT-muted sufficiency vs VT's first flag

import { describe, expect, it } from "vitest";
import {
  VT_SOURCE_ID,
  THRESHOLD_INVESTIGATE,
  THRESHOLD_ACTIONABLE,
  vtCoverageOf,
  earliestSufficiencyDate,
  computeVtConditionedMetrics,
  type VtConditionedFixture,
  type VtConditionedFixtureCase,
} from "@/lib/calibration/vt-conditioned-metrics";
import { makeIndicator, makeEvidence, makeSource } from "./fixtures";
import type { Evidence, Source } from "@/lib/types";

// A routable public IP — NOT an RFC5737 documentation/test range, so the
// authoritative verdict floor (gated on !isReservedOrTestHost) actually applies.
const IP = "45.148.10.141";

const SOURCES: Record<string, Source> = {
  src_curated_a: makeSource({
    id: "src_curated_a",
    reliability: 0.95,
    independentDimension: "feeds-curated-a",
  }),
  src_curated_b: makeSource({
    id: "src_curated_b",
    reliability: 0.95,
    independentDimension: "feeds-curated-b",
  }),
  [VT_SOURCE_ID]: makeSource({
    id: VT_SOURCE_ID,
    reliability: 0.7,
    independentDimension: "av_aggregator",
  }),
};

// Curated malware/C2 attribution — trips authoritativeVerdictFloorLevel
// (malware_association, reliability ≥ 0.7, sourceConfidence ≥ 0.9). Two distinct
// such rows → maliciousStances ≥ 2 → authoritative floor → HIGH (500).
function curatedMalwareRow(over: Partial<Evidence>): Evidence {
  return makeEvidence({
    subjectId: "ind_test",
    claimType: "malware_association",
    claimValue: "attributed to active-C2 family (curated feed)",
    sourceConfidence: 0.95,
    signal: "supporting",
    ...over,
  });
}

function vtSupportingRow(over: Partial<Evidence>): Evidence {
  return makeEvidence({
    subjectId: "ind_test",
    sourceId: VT_SOURCE_ID,
    claimType: "reputation_assertion",
    claimValue: "flagged by multiple engines",
    sourceConfidence: 0.9,
    signal: "supporting",
    ...over,
  });
}

const T0 = "2026-05-01T00:00:00.000Z";
const T1 = "2026-05-03T00:00:00.000Z";
const VT_FLAGGED_AT = "2026-05-20T00:00:00.000Z"; // VT first-detection, well after T1
const NOW = new Date("2026-06-01T00:00:00.000Z");

function baseCase(
  id: string,
  over: Partial<VtConditionedFixtureCase>
): VtConditionedFixtureCase {
  return {
    id,
    indicator: makeIndicator({ id: "ind_test", type: "ip", value: IP }),
    evidence: [],
    sources: SOURCES,
    oracleDisposition: "confirmed_malicious",
    revealingSources: ["src_abuse_ch"],
    capturedAt: T1,
    oracleFirstSeen: "2026-05-02T00:00:00.000Z",
    vtCoverageAtSampling: "blind",
    stratum: "fresh_vt_blind",
    ...over,
  };
}

describe("vtCoverageOf", () => {
  it("is flagging only when VirusTotal contributes a supporting row", () => {
    expect(vtCoverageOf([vtSupportingRow({ id: "e1" })])).toBe("flagging");
    expect(vtCoverageOf([curatedMalwareRow({ id: "e2", sourceId: "src_curated_a" })])).toBe("blind");
    expect(vtCoverageOf([vtSupportingRow({ id: "e3", signal: "neutral" })])).toBe("blind");
  });
});

describe("earliestSufficiencyDate — as-of replay sweep, per threshold", () => {
  const indicator = makeIndicator({ id: "ind_test", type: "ip", value: IP });
  const twoCurated = [
    curatedMalwareRow({ id: "e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
    curatedMalwareRow({ id: "e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
  ];

  it("reaches the actionable floor only once TWO curated stances are present (T1)", () => {
    const suff = earliestSufficiencyDate(indicator, twoCurated, SOURCES, THRESHOLD_ACTIONABLE);
    expect(suff).not.toBeNull();
    expect(suff!.getTime()).toBe(new Date(T1).getTime());
  });

  it("investigate crossing is never later than actionable crossing (monotone bars)", () => {
    const inv = earliestSufficiencyDate(indicator, twoCurated, SOURCES, THRESHOLD_INVESTIGATE);
    const act = earliestSufficiencyDate(indicator, twoCurated, SOURCES, THRESHOLD_ACTIONABLE);
    expect(inv).not.toBeNull();
    expect(inv!.getTime()).toBeLessThanOrEqual(act!.getTime());
  });

  it("returns null when the evidence never reaches the bar (lone VT row)", () => {
    const lone = [vtSupportingRow({ id: "e1", observedAt: T0, assertedAt: T0 })];
    expect(earliestSufficiencyDate(indicator, lone, SOURCES, THRESHOLD_INVESTIGATE)).toBeNull();
  });
});

describe("computeVtConditionedMetrics — recall, precision, and lead, never blended", () => {
  // M1: VT-blind malicious, two curated stances → caught by independent signal.
  const m1 = baseCase("m1-vt-blind-caught", {
    evidence: [
      curatedMalwareRow({ id: "m1e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "m1e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
    ],
    vtCoverageAtSampling: "blind",
    stratum: "fresh_vt_blind",
  });

  // M2: VT-flagging malicious WITH independent corroboration → survives VT mute,
  // AND VT later flagged (reference present) → contributes to lead-time.
  const m2 = baseCase("m2-vt-flag-independent", {
    evidence: [
      curatedMalwareRow({ id: "m2e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "m2e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
      vtSupportingRow({ id: "m2e3", observedAt: T1, assertedAt: T1 }),
    ],
    vtFirstFlaggedAt: VT_FLAGGED_AT,
    vtCoverageAtSampling: "flagging",
    stratum: "aged_vt_covered",
  });

  // M3: VT-flagging malicious, VT-ONLY → collapses when VT is muted (adds nothing).
  // Sampled "blind" → a live-coverage DRIFT (VT caught up). No reference → no lead.
  const m3 = baseCase("m3-vt-only-drift", {
    evidence: [vtSupportingRow({ id: "m3e1", observedAt: T0, assertedAt: T0 })],
    vtCoverageAtSampling: "blind",
    stratum: "aged_vt_covered",
  });

  // B1: benign, clean evidence → must NOT be flagged (no false positive).
  const b1 = baseCase("b1-benign-clean", {
    evidence: [
      makeEvidence({
        id: "b1e1",
        subjectId: "ind_test",
        sourceId: "src_curated_a",
        claimType: "reputation_assertion",
        claimValue: "no adverse reports",
        signal: "contradicting",
        observedAt: T0,
        assertedAt: T0,
      }),
    ],
    oracleDisposition: "confirmed_benign",
    revealingSources: ["src_toplist"],
    vtCoverageAtSampling: "blind",
    stratum: "benign_known_good",
  });

  // B2: benign but the machinery FALSE-POSITIVES (two curated malicious rows on a
  // known-good file) → flagged at both bars. Exercises the FP counter.
  const b2 = baseCase("b2-benign-false-positive", {
    evidence: [
      curatedMalwareRow({ id: "b2e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "b2e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
    ],
    oracleDisposition: "confirmed_benign",
    revealingSources: ["src_toplist"],
    vtCoverageAtSampling: "blind",
    stratum: "benign_known_good",
  });

  const fixture: VtConditionedFixture = {
    generatedAt: NOW.toISOString(),
    cases: [m1, m2, m3, b1, b2],
  };
  const m = computeVtConditionedMetrics(fixture, NOW);

  it("reports both thresholds (200 primary, 500 actionable)", () => {
    expect(m.thresholds).toEqual({ investigate: 200, actionable: 500 });
  });

  it("recall | VT-blind counts only VT-blind malicious, at both bars", () => {
    expect(m.vtBlind.malicious).toBe(1); // M1 only (M3 live-flagging, benigns excluded)
    expect(m.vtBlind.recallInvestigate).toBe(1);
    expect(m.vtBlind.recallActionable).toBe(1); // two curated stances → 500
  });

  it("incremental | VT-flagging is recall with VT muted, at both bars", () => {
    expect(m.vtFlagging.malicious).toBe(2); // M2 + M3
    expect(m.vtFlagging.caughtInvestigate).toBe(1); // M2 survives mute; M3 → 0
    expect(m.vtFlagging.recallInvestigate).toBe(0.5);
    expect(m.vtFlagging.recallActionable).toBe(0.5);
  });

  it("false-positive rate over the known-good arm, at both bars", () => {
    expect(m.benign.benign).toBe(2);
    expect(m.benign.flaggedInvestigate).toBe(1); // B2 only
    expect(m.benign.flaggedActionable).toBe(1);
    expect(m.benign.falsePositiveRateInvestigate).toBe(0.5);
    expect(m.benign.falsePositiveRateActionable).toBe(0.5);
  });

  it("lead time vs VirusTotal is VT-muted, positive, and investigate ≥ actionable", () => {
    expect(m.leadTime.reference).toBe("vt_first_flag");
    // Only M2 carries a VT reference; its independent (VT-muted) sufficiency exists.
    expect(m.leadTime.actionable.n).toBe(1);
    expect(m.leadTime.investigate.n).toBe(1);
    // Actionable sufficiency = T1 (2026-05-03); VT flagged 2026-05-20 → 17 days.
    expect(m.leadTime.actionable.median).toBe(17);
    // Lower bar crosses no later → at least as much warning.
    expect(m.leadTime.investigate.median!).toBeGreaterThanOrEqual(17);
    expect(m.leadTime.actionable.aheadOfReferenceShare).toBe(1);
  });

  it("surfaces coverage drift (M3 sampled blind, VT since caught up)", () => {
    expect(m.coverageDrift).toEqual([
      { id: "m3-vt-only-drift", sampled: "blind", live: "flagging" },
    ]);
  });

  it("emits null metrics for empty régimes rather than a misleading zero", () => {
    const empty = computeVtConditionedMetrics({ generatedAt: NOW.toISOString(), cases: [] }, NOW);
    expect(empty.vtBlind.recallInvestigate).toBeNull();
    expect(empty.vtFlagging.recallActionable).toBeNull();
    expect(empty.benign.falsePositiveRateInvestigate).toBeNull();
    expect(empty.leadTime.investigate.n).toBe(0);
    expect(empty.leadTime.actionable.median).toBeNull();
  });
});
