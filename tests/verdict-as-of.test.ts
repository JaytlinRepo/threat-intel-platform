// Point-in-time replay: as-of evidence selection + source-reliability snapshots.
import { describe, it, expect } from "vitest";
import { computeVerdict, computeVerdictAsOf, selectScoringEvidence } from "@/lib/scoring";
import { sourcesAsOf, type SourceHistorySnapshot } from "@/lib/sources-as-of";
import { makeEvidence, makeIndicator, makeSource } from "./fixtures";

const T0 = new Date("2026-01-01T00:00:00.000Z");
const T1 = new Date("2026-02-01T00:00:00.000Z");
const T2 = new Date("2026-03-01T00:00:00.000Z");
const T3 = new Date("2026-04-01T00:00:00.000Z");

describe("as-of evidence selection", () => {
  it("excludes evidence asserted after the as-of instant", () => {
    const ev = [
      makeEvidence({ id: "e0", assertedAt: T0.toISOString() }),
      makeEvidence({ id: "e_future", assertedAt: T2.toISOString() }),
    ];
    expect(selectScoringEvidence("ind_test", ev, T1).map((e) => e.id)).toEqual(["e0"]);
  });

  it("does not let a supersession asserted after T hide the old row at T", () => {
    const ev = [
      makeEvidence({ id: "e_old", assertedAt: T0.toISOString(), claimType: "reputation_assertion" }),
      makeEvidence({ id: "e_new", assertedAt: T2.toISOString(), supersedes: "e_old", claimType: "reputation_assertion" }),
    ];
    // Before the supersession was asserted, the old row is still authoritative.
    expect(selectScoringEvidence("ind_test", ev, T1).map((e) => e.id)).toEqual(["e_old"]);
    // After it, the new row wins.
    expect(selectScoringEvidence("ind_test", ev, T3).map((e) => e.id)).toEqual(["e_new"]);
  });

  it("applies retraction relative to the as-of instant", () => {
    const ev = [makeEvidence({ id: "e0", assertedAt: T0.toISOString(), retractedAt: T2.toISOString() })];
    expect(selectScoringEvidence("ind_test", ev, T1).map((e) => e.id)).toEqual(["e0"]); // not yet retracted
    expect(selectScoringEvidence("ind_test", ev, T3)).toHaveLength(0); // retracted by T3
  });

  it("revives the predecessor when the superseding claim is retracted", () => {
    const ev = [
      makeEvidence({ id: "e_old", assertedAt: T0.toISOString(), claimType: "reputation_assertion" }),
      makeEvidence({
        id: "e_new",
        assertedAt: T1.toISOString(),
        supersedes: "e_old",
        claimType: "reputation_assertion",
        retractedAt: T2.toISOString(),
      }),
    ];
    expect(selectScoringEvidence("ind_test", ev, T1).map((e) => e.id)).toEqual(["e_new"]);
    expect(selectScoringEvidence("ind_test", ev, T3).map((e) => e.id)).toEqual(["e_old"]);
  });

  it("revives the predecessor when the superseding claim has expired", () => {
    const ev = [
      makeEvidence({ id: "e_old", assertedAt: T0.toISOString(), claimType: "reputation_assertion" }),
      makeEvidence({
        id: "e_new",
        assertedAt: T1.toISOString(),
        supersedes: "e_old",
        claimType: "reputation_assertion",
        validUntil: T2.toISOString(),
      }),
    ];
    expect(selectScoringEvidence("ind_test", ev, T1).map((e) => e.id)).toEqual(["e_new"]);
    // validUntil is exclusive (< asOf): still active at T2, expired by T3.
    expect(selectScoringEvidence("ind_test", ev, T2).map((e) => e.id)).toEqual(["e_new"]);
    expect(selectScoringEvidence("ind_test", ev, T3).map((e) => e.id)).toEqual(["e_old"]);
  });
});

describe("point-in-time source reliability", () => {
  const hist: SourceHistorySnapshot[] = [
    { sourceId: "src_a", effectiveFrom: T0, payload: makeSource({ id: "src_a", reliability: 0.9 }) },
    { sourceId: "src_a", effectiveFrom: T2, payload: makeSource({ id: "src_a", reliability: 0.3 }) },
  ];

  it("sourcesAsOf resolves the snapshot effective at the instant", () => {
    expect(sourcesAsOf(hist, T1).src_a!.reliability).toBe(0.9);
    expect(sourcesAsOf(hist, T3).src_a!.reliability).toBe(0.3);
    expect(sourcesAsOf(hist, new Date("2025-06-01")).src_a).toBeUndefined(); // before first snapshot
  });

  it("higher reliability yields a higher score at the same instant", () => {
    const indicator = makeIndicator({ type: "ip" });
    const evidence = [
      makeEvidence({ id: "e0", sourceId: "src_a", signal: "supporting", claimType: "reputation_assertion", assertedAt: T0.toISOString() }),
    ];
    const hi = computeVerdict(indicator, evidence, sourcesAsOf(hist, T1), T1, { scoringScope: "external" });
    const lo = computeVerdict(indicator, evidence, { src_a: makeSource({ id: "src_a", reliability: 0.3 }) }, T1, { scoringScope: "external" });
    expect(hi.score).toBeGreaterThan(lo.score);
  });

  it("computeVerdictAsOf is a faithful replay over the as-of catalog", () => {
    const indicator = makeIndicator({ type: "ip" });
    const evidence = [makeEvidence({ id: "e0", sourceId: "src_a", signal: "supporting", claimType: "reputation_assertion", assertedAt: T0.toISOString() })];
    const catalog = sourcesAsOf(hist, T1);
    const replay = computeVerdictAsOf(indicator, evidence, catalog, T1, { scoringScope: "external" });
    const direct = computeVerdict(indicator, evidence, catalog, T1, { scoringScope: "external" });
    expect(replay.score).toBe(direct.score);
  });
});
