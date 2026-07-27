import { describe, expect, it } from "vitest";
import { recomputeVerdictWithMutedSources } from "@/lib/scoring-source-mute";
import { makeEvidence, makeIndicator, makeSource, NOW } from "./fixtures";
import type { Evidence, Source } from "@/lib/types";

const OPTIONS = { scoringScope: "external" } as const;

const indicator = makeIndicator({ type: "ip", value: "203.0.113.55" });

const sources: Record<string, Source> = {
  src_a: makeSource({
    id: "src_a",
    name: "Feed A",
    independentDimension: "feeds-commercial",
    reliability: 0.85,
  }),
  src_b: makeSource({
    id: "src_b",
    name: "Scanner B",
    independentDimension: "internet-scanning",
    reliability: 0.85,
  }),
};

// Two supporting sources on independent dimensions — corroboration lifts the
// score, so removing one materially lowers it.
const evidence: Evidence[] = [
  makeEvidence({
    id: "e1",
    sourceId: "src_a",
    claimType: "reputation_assertion",
    claimValue: "listed on commercial blocklist",
    signal: "supporting",
    sourceConfidence: 0.9,
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  }),
  makeEvidence({
    id: "e2",
    sourceId: "src_b",
    claimType: "reputation_assertion",
    claimValue: "observed scanning",
    signal: "supporting",
    sourceConfidence: 0.85,
    observedAt: "2026-05-10T00:00:00.000Z",
    assertedAt: "2026-05-10T00:00:00.000Z",
  }),
];

describe("recomputeVerdictWithMutedSources", () => {
  it("muting a supporting source lowers the score and reports the delta", () => {
    const result = recomputeVerdictWithMutedSources({
      indicator,
      evidence,
      sources,
      mutedSourceIds: ["src_a"],
      now: NOW,
      options: OPTIONS,
    });

    expect(result.mutedEvidenceCount).toBe(1);
    expect(result.muted.score).toBeLessThan(result.full.score);
    expect(result.scoreDelta).toBe(result.muted.score - result.full.score);
    expect(result.scoreDelta).toBeLessThan(0);
  });

  it("muting an absent source is a no-op — delta 0, verdict unchanged", () => {
    const result = recomputeVerdictWithMutedSources({
      indicator,
      evidence,
      sources,
      mutedSourceIds: ["src_does_not_exist"],
      now: NOW,
      options: OPTIONS,
    });

    expect(result.mutedEvidenceCount).toBe(0);
    expect(result.scoreDelta).toBe(0);
    expect(result.muted.score).toBe(result.full.score);
  });

  it("is deterministic — same inputs and clock reproduce the exact score", () => {
    const a = recomputeVerdictWithMutedSources({
      indicator,
      evidence,
      sources,
      mutedSourceIds: ["src_a"],
      now: NOW,
      options: OPTIONS,
    });
    const b = recomputeVerdictWithMutedSources({
      indicator,
      evidence,
      sources,
      mutedSourceIds: ["src_a"],
      now: NOW,
      options: OPTIONS,
    });

    expect(b.full.score).toBe(a.full.score);
    expect(b.muted.score).toBe(a.muted.score);
    expect(b.scoreDelta).toBe(a.scoreDelta);
  });

  it("muting every source removes all evidence and does not throw", () => {
    const result = recomputeVerdictWithMutedSources({
      indicator,
      evidence,
      sources,
      mutedSourceIds: ["src_a", "src_b"],
      now: NOW,
      options: OPTIONS,
    });

    expect(result.mutedEvidenceCount).toBe(evidence.length);
    expect(result.muted.score).toBeLessThanOrEqual(result.full.score);
  });
});
