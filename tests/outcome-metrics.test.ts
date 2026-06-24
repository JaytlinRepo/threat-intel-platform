import { describe, expect, it } from "vitest";
import { computeOutcomeMetrics } from "@/lib/outcome-metrics";
import type { Case, Disposition, PlatformEvent } from "@/lib/types";
import { makeIndicator } from "./fixtures";

const NOW = new Date("2026-06-16T12:00:00.000Z").getTime();

describe("computeOutcomeMetrics", () => {
  it("counts high-confidence blocks and false positives in the window", () => {
    const events: PlatformEvent[] = [
      {
        id: "e1",
        at: new Date(NOW - 2 * 86_400_000).toISOString(),
        kind: "disposition.received",
        scope: { kind: "indicator", id: "ind_a" },
        payload: {
          indicatorId: "ind_a",
          outcome: "blocked",
          verdictScoreAtTime: 820,
        },
      },
      {
        id: "e2",
        at: new Date(NOW - 1 * 86_400_000).toISOString(),
        kind: "disposition.received",
        scope: { kind: "indicator", id: "ind_b" },
        payload: {
          indicatorId: "ind_b",
          outcome: "bypassed",
          bypassCause: "timing_gap",
          verdictScoreAtTime: 760,
        },
      },
    ];

    const dispositions: Disposition[] = [
      {
        id: "d1",
        indicatorId: "ind_a",
        controlId: "ctrl_1",
        controlKind: "ngfw",
        deployedAt: new Date(NOW - 2 * 86_400_000).toISOString(),
        outcome: "blocked",
        analystConfirmed: true,
        encounterCount: 2,
        blockCount: 2,
      },
      {
        id: "d2",
        indicatorId: "ind_c",
        controlId: "ctrl_1",
        controlKind: "ngfw",
        deployedAt: new Date(NOW - 1 * 86_400_000).toISOString(),
        outcome: "false_positive",
        analystConfirmed: true,
        encounterCount: 1,
        blockCount: 0,
      },
    ];

    const indicators = [
      makeIndicator({
        id: "ind_a",
        createdAt: new Date(NOW - 4 * 86_400_000).toISOString(),
      }),
      makeIndicator({
        id: "ind_b",
        createdAt: new Date(NOW - 3 * 86_400_000).toISOString(),
      }),
      makeIndicator({ id: "ind_scan", isMassScanner: true, internalObservation: false }),
    ];

    const metrics = computeOutcomeMetrics({
      events,
      dispositions,
      indicators,
      cases: [],
      windowDays: 7,
      now: NOW,
    });

    expect(metrics.risksCaughtPreExploit).toBe(1);
    expect(metrics.falsePositivesCaught).toBe(1);
    expect(metrics.noiseSuppressed).toBe(1);
    expect(metrics.blockEffectivenessPct).toBe(50);
    expect(metrics.meanTimeToDecisionHours).toBe(48);
    expect(metrics.analystHoursSaved).toBeGreaterThan(0);
  });

  it("counts recommendation challenges from case notes", () => {
    const cases: Case[] = [
      {
        id: "case_1",
        title: "Challenge",
        status: "open",
        severity: "routine",
        assignedTo: "u_test",
        createdAt: new Date(NOW - 1 * 86_400_000).toISOString(),
        intelligenceRequirementIds: [],
        indicatorIds: ["ind_a"],
        summary: "test",
        notes: [
          {
            id: "n1",
            at: new Date(NOW - 1 * 86_400_000).toISOString(),
            authorId: "u_test",
            body: "Challenged platform recommendation: Block this domain (82% confidence).",
            mentions: [],
          },
        ],
      },
    ];

    const metrics = computeOutcomeMetrics({
      events: [],
      dispositions: [],
      indicators: [],
      cases,
      windowDays: 7,
      now: NOW,
    });

    expect(metrics.recommendationChallenges).toBe(1);
  });
});
