// Deterministic guard for the VT-conditioned measurement instrument. No network,
// no LLM — synthetic cases drive the real scoring engine so the test validates the
// INSTRUMENT's logic (VT partition, VT-mute isolation, as-of lead-time sweep, null
// semantics, coverage-drift detection), NOT the scoring calibration itself.
//
// The two régimes this instrument exists to keep separate:
//   • recall | VT-blind    — value proposition (full verdict; VT contributes nothing)
//   • incremental | VT-flag — recall after muting VT (does independent evidence flag?)
// A single blended number would hide which régime produced it; these tests assert
// the two are computed over disjoint, correctly-partitioned case sets.

import { describe, expect, it } from "vitest";
import {
  VT_SOURCE_ID,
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

// Two distinct curated feeds (reliability ≥ CURATED_FEED_RELIABILITY 0.7) plus VT.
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

// A curated, high-confidence malware/C2 attribution row — the kind that trips
// authoritativeVerdictFloorLevel (malware_association, reliability ≥ 0.7,
// sourceConfidence ≥ 0.9). Two of these (distinct sources) → maliciousStances ≥ 2
// → authoritative floor → HIGH (500) → caught.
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
const FEED_LISTED = "2026-05-10T00:00:00.000Z"; // abuse.ch first_seen
const NOW = new Date("2026-06-01T00:00:00.000Z"); // measurement instant, after all evidence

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
    oracleFirstSeen: FEED_LISTED,
    vtCoverageAtSampling: "blind",
    stratum: "fresh_vt_blind",
    ...over,
  };
}

describe("vtCoverageOf", () => {
  it("is flagging when VirusTotal contributes a supporting row", () => {
    expect(vtCoverageOf([vtSupportingRow({ id: "e1" })])).toBe("flagging");
  });

  it("is blind when src_vt is absent", () => {
    expect(vtCoverageOf([curatedMalwareRow({ id: "e1", sourceId: "src_curated_a" })])).toBe(
      "blind"
    );
  });

  it("is blind when VirusTotal is present but not supporting (clean / neutral)", () => {
    expect(
      vtCoverageOf([vtSupportingRow({ id: "e1", signal: "neutral" })])
    ).toBe("blind");
  });
});

describe("earliestSufficiencyDate — as-of replay sweep", () => {
  it("returns the earliest instant the case crosses the flag threshold", () => {
    const indicator = makeIndicator({ id: "ind_test", type: "ip", value: IP });
    const evidence = [
      curatedMalwareRow({ id: "e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
    ];
    const suff = earliestSufficiencyDate(indicator, evidence, SOURCES);
    expect(suff).not.toBeNull();
    // Two curated stances are required for the authoritative floor, so sufficiency
    // cannot precede the second row's assertion (T1) and cannot exceed it.
    expect(suff!.getTime()).toBe(new Date(T1).getTime());
  });

  it("returns null when the case never becomes sufficient", () => {
    const indicator = makeIndicator({ id: "ind_test", type: "ip", value: IP });
    // A lone VT supporting row does not reach the flag threshold on an IP.
    const evidence = [vtSupportingRow({ id: "e1", observedAt: T0, assertedAt: T0 })];
    expect(earliestSufficiencyDate(indicator, evidence, SOURCES)).toBeNull();
  });
});

describe("computeVtConditionedMetrics — two régimes, never blended", () => {
  // M1: VT-blind malicious, two curated stances → caught by independent signal.
  const m1 = baseCase("m1-vt-blind-caught", {
    evidence: [
      curatedMalwareRow({ id: "m1e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "m1e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
    ],
    vtCoverageAtSampling: "blind",
    stratum: "fresh_vt_blind",
  });

  // M2: VT-flagging malicious WITH independent corroboration → survives VT mute.
  const m2 = baseCase("m2-vt-flag-independent", {
    evidence: [
      curatedMalwareRow({ id: "m2e1", sourceId: "src_curated_a", observedAt: T0, assertedAt: T0 }),
      curatedMalwareRow({ id: "m2e2", sourceId: "src_curated_b", observedAt: T1, assertedAt: T1 }),
      vtSupportingRow({ id: "m2e3", observedAt: T1, assertedAt: T1 }),
    ],
    vtCoverageAtSampling: "flagging",
    stratum: "aged_vt_covered",
  });

  // M3: VT-flagging malicious, VT-ONLY → collapses to 0 when VT is muted (adds
  // nothing). Also sampled "blind" → a live-coverage DRIFT (VT caught up).
  const m3 = baseCase("m3-vt-only-drift", {
    evidence: [vtSupportingRow({ id: "m3e1", observedAt: T0, assertedAt: T0 })],
    vtCoverageAtSampling: "blind",
    stratum: "aged_vt_covered",
  });

  // B1: benign — must not enter either recall denominator.
  const b1 = baseCase("b1-benign", {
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
    stratum: "fresh_vt_blind",
  });

  const fixture: VtConditionedFixture = {
    generatedAt: NOW.toISOString(),
    cases: [m1, m2, m3, b1],
  };
  const m = computeVtConditionedMetrics(fixture, NOW);

  it("recall | VT-blind counts only VT-blind malicious cases (full verdict)", () => {
    expect(m.vtBlind.malicious).toBe(1); // M1 only (M3 is live-flagging, B1 benign)
    expect(m.vtBlind.caught).toBe(1);
    expect(m.vtBlind.recall).toBe(1);
  });

  it("incremental | VT-flagging counts VT-flagging malicious, scored with VT muted", () => {
    expect(m.vtFlagging.malicious).toBe(2); // M2 + M3
    expect(m.vtFlagging.caught).toBe(1); // M2 survives the mute; M3 collapses to 0
    expect(m.vtFlagging.recall).toBe(0.5);
  });

  it("lead-time distribution covers only VT-blind CATCHES and is positive when early", () => {
    expect(m.leadTime.n).toBe(1);
    // Sufficiency at T1 (2026-05-03), feed listed 2026-05-10 → 7 days of warning.
    expect(m.leadTime.median).toBe(7);
    expect(m.leadTime.min).toBe(7);
    expect(m.leadTime.max).toBe(7);
    expect(m.leadTime.aheadOfFeedShare).toBe(1);
  });

  it("surfaces coverage drift (sampled blind, VT since caught up)", () => {
    expect(m.coverageDrift).toEqual([
      { id: "m3-vt-only-drift", sampled: "blind", live: "flagging" },
    ]);
  });

  it("emits null metrics for an empty régime rather than a misleading zero", () => {
    const empty = computeVtConditionedMetrics({ generatedAt: NOW.toISOString(), cases: [] }, NOW);
    expect(empty.vtBlind.recall).toBeNull();
    expect(empty.vtFlagging.recall).toBeNull();
    expect(empty.leadTime.n).toBe(0);
    expect(empty.leadTime.median).toBeNull();
    expect(empty.leadTime.aheadOfFeedShare).toBeNull();
  });
});
