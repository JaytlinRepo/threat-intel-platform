import { describe, expect, it } from "vitest";
import {
  deriveScoreBias,
  proposeScoreCalibration,
  SCORE_BIAS_THRESHOLD,
} from "@/lib/outcome-ledger/score-calibration";
import type { LabeledOutcome } from "@/lib/outcome-ledger/ledger";
import type { Bucket, IndicatorType } from "@/lib/types";

let seq = 0;

function outcome(
  type: IndicatorType,
  score: number,
  disposition: "confirmed_malicious" | "confirmed_benign" | "unrevealed"
): LabeledOutcome {
  const bucket: Bucket =
    score >= 800 ? "critical" : score >= 500 ? "high" : score >= 200 ? "medium" : "low";
  const id = `s${seq++}`;
  return {
    verdict: {
      tenantId: "",
      indicatorId: id,
      value: "",
      type,
      scoredAt: "2026-07-01T00:00:00.000Z",
      score,
      bucket,
      confidence: 0.7,
      sourceCount: 0,
      pinnedParams: {} as never,
    },
    outcome: { indicatorId: id, disposition, revealingSources: [] },
  };
}

function many(
  n: number,
  type: IndicatorType,
  score: number,
  disposition: "confirmed_malicious" | "confirmed_benign" | "unrevealed"
): LabeledOutcome[] {
  return Array.from({ length: n }, () => outcome(type, score, disposition));
}

describe("proposeScoreCalibration", () => {
  it("flags UNDER-scoring: confirmed-malicious IPs mostly landing LOW (the C2 class)", () => {
    const labeled = [
      // 40 confirmed-malicious IPs scored LOW (blind spots) + 10 correctly medium.
      ...many(40, "ip", 60, "confirmed_malicious"),
      ...many(10, "ip", 260, "confirmed_malicious"),
      // A healthy benign population so specificity is fine.
      ...many(40, "ip", 20, "confirmed_benign"),
    ];
    const proposal = proposeScoreCalibration(labeled);

    expect(proposal.actionable).toBe(true);
    const ipFinding = proposal.findings.find((f) => f.segment === "ip");
    expect(ipFinding?.direction).toBe("under_scoring");
    // 40/50 malicious scored low → 80% blind-spot rate.
    expect(ipFinding!.severity).toBeGreaterThan(0.8 - SCORE_BIAS_THRESHOLD - 1e-9);
    expect(ipFinding!.message).toMatch(/UNDER-scores/);
  });

  it("flags OVER-scoring: confirmed-benign domains landing MEDIUM+", () => {
    const labeled = [
      ...many(35, "domain", 300, "confirmed_benign"), // false positives
      ...many(15, "domain", 40, "confirmed_benign"),
      ...many(40, "domain", 600, "confirmed_malicious"), // detected fine
    ];
    const proposal = proposeScoreCalibration(labeled);

    const finding = proposal.findings.find((f) => f.segment === "domain");
    expect(finding?.direction).toBe("over_scoring");
    expect(finding!.message).toMatch(/OVER-scores/);
  });

  it("stays silent when scoring tracks oracle truth (well separated)", () => {
    const labeled = [
      ...many(40, "ip", 700, "confirmed_malicious"),
      ...many(40, "ip", 30, "confirmed_benign"),
    ];
    const proposal = proposeScoreCalibration(labeled);

    expect(proposal.actionable).toBe(false);
    expect(proposal.findings).toHaveLength(0);
    expect(proposal.notes[0]).toMatch(/tracks oracle truth/);
  });

  it("does not fire below the min-sample gate", () => {
    const labeled = [
      ...many(5, "ip", 60, "confirmed_malicious"), // under threshold count
      ...many(5, "ip", 20, "confirmed_benign"),
    ];
    const proposal = proposeScoreCalibration(labeled);

    expect(proposal.actionable).toBe(false);
    expect(proposal.notes[0]).toMatch(/accumulate more/);
  });

  it("honors a caller-supplied min-sample gate", () => {
    const labeled = [
      ...many(5, "ip", 60, "confirmed_malicious"),
      ...many(5, "ip", 20, "confirmed_benign"),
    ];
    const proposal = proposeScoreCalibration(labeled, {
      minRevealedPerDisposition: 5,
    });

    expect(proposal.actionable).toBe(true);
    expect(proposal.findings.some((finding) => finding.segment === "ip")).toBe(true);
  });

  it("ignores unrevealed outcomes and reports per-type separation stats", () => {
    const labeled = [
      ...many(40, "ip", 60, "confirmed_malicious"),
      ...many(40, "ip", 20, "confirmed_benign"),
      ...many(100, "ip", 500, "unrevealed"), // must not skew medians/rates
    ];
    const bias = deriveScoreBias(labeled);
    const ip = bias.find((b) => b.segment === "ip")!;

    expect(ip.revealedMalicious).toBe(40);
    expect(ip.revealedBenign).toBe(40);
    expect(ip.medianScoreMalicious).toBe(60);
    expect(ip.medianScoreBenign).toBe(20);
    expect(ip.blindSpotRate).toBe(1); // all malicious scored low
    expect(ip.direction).toBe("under_scoring");
  });
});
