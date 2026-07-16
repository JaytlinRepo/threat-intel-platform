// End-to-end environment simulation: run the whole realistic corpus (~500
// indicators with real evidence + sources) through the full pipeline and report
// what happens at scale —
//   verdict → recommendation → ActionProposal → delegation gate → next move
// plus simulated analyst dispositions fed back into reliability calibration.
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCalibrationCorpus } from "@/lib/calibration/corpus";
import { bucketFromScore, bucketLabel, computeVerdict } from "@/lib/scoring";
import { computeIndicatorRecommendation } from "@/lib/indicator-recommendation";
import { buildProposalFromRecommendation } from "@/lib/recommendation-to-proposal";
import {
  describeProposedAction,
  resolveDelegation,
  type DelegationPolicy,
} from "@/lib/supervised-autonomy";
import { aggregateReliabilityProposals } from "@/lib/reliability-calibration";
import type { Bucket, DispositionOutcome, Source, VerdictFactor } from "@/lib/types";

const corpus = buildCalibrationCorpus();
// Pin "now" at/after every corpus assertion so nothing is dropped by the as-of filter.
const NOW = new Date(
  Math.max(
    0,
    ...corpus.flatMap((c) =>
      c.evidence.map((e) => Date.parse(e.assertedAt)).filter((n) => !Number.isNaN(n))
    )
  )
);

// Operator delegated everything to auto; the guardrails decide what actually runs.
const policy: DelegationPolicy = {
  default: "propose",
  levels: {
    add_watchlist: "auto",
    create_ticket: "auto",
    block_network: "auto",
    push_indicator: "auto",
  },
};

// Ground truth we'd get from an analyst disposition, derived from the case label.
function outcomeFromBucket(bucket: Bucket): DispositionOutcome {
  if (bucket === "critical" || bucket === "high") return "blocked"; // malicious
  if (bucket === "benign" || bucket === "low") return "false_positive"; // benign
  return "no_encounter"; // ambiguous → no reliability signal
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

describe("environment simulation — full dataset through the pipeline", () => {
  it("runs the whole corpus end-to-end and reports the flow", () => {
    const verdicts: Record<string, number> = {};
    const recommendations: Record<string, number> = {};
    const autonomy: Record<string, number> = { auto: 0, propose: 0, notify: 0, none: 0 };
    const samples: Record<string, string>[] = [];
    const observations: { outcome: DispositionOutcome; factors: readonly VerdictFactor[] }[] = [];
    const mergedSources: Record<string, Source> = {};

    for (const c of corpus) {
      const verdict = computeVerdict(c.indicator, c.evidence, c.sources, NOW, {
        scoringScope: c.scope,
      });
      const bucket = bucketLabel(bucketFromScore(verdict.score));
      verdicts[bucket] = (verdicts[bucket] ?? 0) + 1;

      const recommendation = computeIndicatorRecommendation(
        c.indicator,
        verdict,
        c.evidence,
        c.sources
      );
      recommendations[recommendation.action] = (recommendations[recommendation.action] ?? 0) + 1;

      const proposal = buildProposalFromRecommendation(recommendation, c.indicator, NOW);
      if (!proposal) {
        autonomy.none++;
      } else {
        const decision = resolveDelegation({ proposal, policy });
        autonomy[decision.disposition]++;
        if (samples.length < 6 && decision.disposition === "propose") {
          const view = describeProposedAction({
            proposal,
            decision,
            targetLabel: c.indicator.value,
          });
          samples.push({
            indicator: c.indicator.value.slice(0, 24),
            recommendation: `${recommendation.actionLabel} · ${recommendation.confidencePct}%`,
            nextMove: view.action,
            status: view.statusLabel,
            reason: decision.reason,
          });
        }
      }

      // Feed a simulated disposition into the reliability-learning loop.
      const outcome = outcomeFromBucket(c.expectedBucket);
      if (outcome !== "no_encounter" && outcome !== "pending") {
        observations.push({ outcome, factors: verdict.decomposition });
        for (const [id, source] of Object.entries(c.sources)) mergedSources[id] = source;
      }
    }

    const reliabilityProposals = aggregateReliabilityProposals({
      observations,
      sources: mergedSources,
    });

    const report = {
      dataset: `${corpus.length} realistic indicators (synthetic + seed + live snapshot)`,
      verdicts,
      recommendations,
      supervisedAutonomy: autonomy,
      sampleNextMoves: samples,
      reliabilityLoop: {
        dispositionsSimulated: observations.length,
        proposedAdjustments: reliabilityProposals.map((p) => ({
          source: p.sourceId,
          reliability: `${round(p.currentReliability)} → ${round(p.proposedReliability)}`,
          correct: p.correctVotes,
          wrong: p.wrongVotes,
          fromDispositions: p.dispositionCount,
        })),
      },
    };
    writeFileSync("/tmp/env-simulation.json", JSON.stringify(report, null, 2));

    // Sanity — the whole dataset flowed through every stage.
    expect(corpus.length).toBeGreaterThanOrEqual(500);
    expect(Object.values(verdicts).reduce((a, b) => a + b, 0)).toBe(corpus.length);
    expect(autonomy.auto + autonomy.propose + autonomy.notify + autonomy.none).toBe(corpus.length);
    expect(recommendations.block ?? 0).toBeGreaterThan(0);
    expect(observations.length).toBeGreaterThan(0);
  }, 60_000);
});
