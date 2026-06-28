import { describe, expect, it } from "vitest";
import { computeScoreDispositionDisagreements } from "@/lib/score-disposition-calibration";
import { seedEvents, seedIndicators } from "@/lib/seed";

describe("computeScoreDispositionDisagreements", () => {
  it("flags false positives recorded against high verdict scores", () => {
    const disagreements = computeScoreDispositionDisagreements(seedEvents, seedIndicators);
    const fp = disagreements.find((row) => row.kind === "false_positive_high_score");
    expect(fp).toBeDefined();
    expect(fp?.indicatorId).toBe("ind_009");
    expect(fp?.verdictScoreAtTime).toBeGreaterThanOrEqual(500);
  });

  it("flags critical-score bypasses", () => {
    const disagreements = computeScoreDispositionDisagreements(seedEvents, seedIndicators);
    expect(
      disagreements.some((row) => row.kind === "bypassed_critical_score")
    ).toBe(true);
  });

  it("ignores aligned low-score false positives", () => {
    const disagreements = computeScoreDispositionDisagreements(
      [
        {
          id: "ev_test",
          at: new Date().toISOString(),
          kind: "disposition.received",
          actorId: "u_priya",
          scope: { kind: "indicator", id: "ind_x" },
          payload: {
            indicatorId: "ind_x",
            outcome: "false_positive",
            verdictScoreAtTime: 320,
          },
        },
      ],
      [
        {
          id: "ind_x",
          type: "ip",
          value: "203.0.113.9",
          state: "published",
          createdAt: new Date().toISOString(),
          submittedBy: "u_priya",
          sensitivity: "TLP:AMBER",
          activityClass: "unknown",
          tags: [],
          threatGroupIds: [],
          campaignIds: [],
          internalObservation: false,
          isMassScanner: false,
        },
      ]
    );
    expect(disagreements).toHaveLength(0);
  });
});
