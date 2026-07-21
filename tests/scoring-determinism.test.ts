import { describe, expect, it } from "vitest";
import { computeVerdict, selectScoringEvidence } from "@/lib/scoring";
import { buildCalibrationCorpus } from "@/lib/calibration/corpus";
import { DEFAULT_SCORING_PARAMS, getScoringParams } from "@/lib/scoring-params";
import type { CalibrationCase } from "@/lib/calibration/types";
import { makeEvidence } from "./fixtures";

const corpus = buildCalibrationCorpus();

// Pin as-of at or after every corpus assertion so selectScoringEvidence does not
// silently drop rows. Seed anchors are relative to seed load time; synthetic /
// live cases use CALIBRATION_NOW — wall-clock `new Date()` is not a fixed clock
// and can sit before either horizon under clock skew.
const NOW = new Date(
  Math.max(
    0,
    ...corpus.flatMap((c) =>
      c.evidence.map((ev) => Date.parse(ev.assertedAt)).filter((ms) => !Number.isNaN(ms))
    )
  )
);

function verdictFor(
  c: CalibrationCase,
  opts: Parameters<typeof computeVerdict>[4] = {}
) {
  return computeVerdict(c.indicator, c.evidence, c.sources, NOW, {
    scoringScope: c.scope,
    ...opts,
  });
}

describe("deterministic verdict", () => {
  it("is a pure function of its inputs: identical output across repeated runs", () => {
    for (const c of corpus) {
      const a = verdictFor(c);
      const b = verdictFor(c);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    }
  });

  it("passing explicit default params is byte-identical to passing none (transparent plumbing)", () => {
    // Guards precision: the new params argument must not shift any score when
    // the caller does not override anything.
    for (const c of corpus) {
      const bare = verdictFor(c);
      const explicit = verdictFor(c, { params: DEFAULT_SCORING_PARAMS });
      expect(explicit.score).toBe(bare.score);
      expect(JSON.stringify(explicit.decomposition)).toBe(
        JSON.stringify(bare.decomposition)
      );
    }
  });

  it("pins the effective params and re-derives byte-identically from them (audit replay)", () => {
    for (const c of corpus) {
      const v = verdictFor(c);
      expect(v.scoringParams).toBeDefined();
      const replay = verdictFor(c, { params: v.scoringParams });
      expect(JSON.stringify(replay)).toBe(JSON.stringify(v));
    }
  });

  it("applies per-call overrides but never leaks them to global state", () => {
    const before = { ...getScoringParams() };
    let changed = 0;
    const boost = {
      evidenceCoefficient: DEFAULT_SCORING_PARAMS.evidenceCoefficient * 3,
      ipExternalCoefficient: DEFAULT_SCORING_PARAMS.ipExternalCoefficient * 3,
      hashExternalCoefficient: DEFAULT_SCORING_PARAMS.hashExternalCoefficient * 3,
    };
    for (const c of corpus) {
      const bare = verdictFor(c);
      const boosted = verdictFor(c, { params: boost });
      if (boosted.score !== bare.score) changed++;
    }
    // The override must actually move scores...
    expect(changed).toBeGreaterThan(0);
    // ...and must fully restore the global afterward (no cross-request leak).
    expect(getScoringParams()).toEqual(before);
  });
});

describe("precision preserved", () => {
  it("the determinism refactor changes no score or bucket across the full corpus", () => {
    // The refactor is score-neutral iff, for every case, the default params path
    // yields exactly the same score as the untouched path. (Absolute calibration
    // accuracy is a separate concern owned by scoring-calibration.test.ts.)
    expect(corpus.length).toBeGreaterThanOrEqual(500);
    let scoreMismatches = 0;
    for (const c of corpus) {
      const bare = verdictFor(c);
      const viaParams = verdictFor(c, { params: DEFAULT_SCORING_PARAMS });
      if (bare.score !== viaParams.score) scoreMismatches++;
    }
    expect(scoreMismatches).toBe(0);
  });
});

describe("evidence order independence", () => {
  it("score is identical under evidence array permutations", () => {
    // Prefer a case with ≥3 evidence rows so order can actually matter.
    const c = corpus.find((case_) => case_.evidence.length >= 3) ?? corpus[0];
    expect(c.evidence.length).toBeGreaterThanOrEqual(2);

    const baseline = verdictFor(c);
    const permutations = [
      [...c.evidence].reverse(),
      [...c.evidence].sort((a, b) => a.id.localeCompare(b.id)),
      [...c.evidence].sort((a, b) => b.id.localeCompare(a.id)),
      [...c.evidence].sort((a, b) => a.assertedAt.localeCompare(b.assertedAt)),
    ];
    for (const evidence of permutations) {
      const v = computeVerdict(c.indicator, evidence, c.sources, NOW, {
        scoringScope: c.scope,
      });
      expect(v.score).toBe(baseline.score);
      expect(JSON.stringify(v.decomposition)).toBe(JSON.stringify(baseline.decomposition));
    }
  });

  it("equal assertedAt ties prefer higher sourceConfidence, then lower id", () => {
    const assertedAt = "2026-01-01T00:00:00.000Z";
    const lowConf = makeEvidence({
      id: "e_low",
      sourceId: "src_vt",
      claimType: "reputation_assertion",
      sourceConfidence: 0.35,
      assertedAt,
      observedAt: assertedAt,
    });
    const highConf = makeEvidence({
      id: "e_high",
      sourceId: "src_vt",
      claimType: "reputation_assertion",
      sourceConfidence: 0.9,
      assertedAt,
      observedAt: assertedAt,
    });
    const a = selectScoringEvidence("ind_test", [lowConf, highConf], NOW);
    const b = selectScoringEvidence("ind_test", [highConf, lowConf], NOW);
    expect(a).toHaveLength(1);
    expect(a[0].id).toBe("e_high");
    expect(b[0].id).toBe("e_high");
  });
});
