import { describe, expect, it } from "vitest";
import {
  buildIndicatorInsightsMetrics,
  buildIndicatorInsightsExportRows,
  collectActionTimestamps,
  computeDayOfWeekRows,
  computeDispositionDailySeries,
  computeDispositionTotals,
  computeHourOfDayUtcHistogram,
  INSIGHTS_WINDOW_DAYS,
} from "@/lib/indicator-insights";
import { makeEvidence } from "./fixtures";
import type { Disposition } from "@/lib/types";

const NOW = Date.parse("2026-07-21T12:00:00.000Z");

function makeDisposition(over: Partial<Disposition> = {}): Disposition {
  return {
    id: "disp_1",
    indicatorId: "ind_test",
    controlId: "ctrl_1",
    controlKind: "ngfw",
    deployedAt: "2026-07-20T12:00:00.000Z",
    outcome: "blocked",
    analystConfirmed: true,
    encounterCount: 1,
    blockCount: 1,
    lastEncounterAt: "2026-07-20T12:00:00.000Z",
    ...over,
  };
}

describe("time-of-action histograms", () => {
  it("buckets UTC hour and weekday from evidence + dispositions", () => {
    // Tuesday 14:00 UTC and Tuesday 14:30 UTC + Monday 09:00 UTC
    const evidence = [
      makeEvidence({
        id: "e1",
        observedAt: "2026-07-21T14:00:00.000Z",
        assertedAt: "2026-07-21T14:00:00.000Z",
      }),
      makeEvidence({
        id: "e2",
        observedAt: "2026-07-21T14:30:00.000Z",
        assertedAt: "2026-07-21T14:30:00.000Z",
      }),
      makeEvidence({
        id: "e3",
        observedAt: "2026-07-20T09:00:00.000Z",
        assertedAt: "2026-07-20T09:00:00.000Z",
      }),
    ];
    const dispositions = [
      makeDisposition({ lastEncounterAt: "2026-07-21T14:15:00.000Z" }),
    ];
    const stamps = collectActionTimestamps("ind_test", evidence, dispositions);
    expect(stamps).toHaveLength(4);

    const hours = computeHourOfDayUtcHistogram(stamps);
    expect(hours[14]).toBe(3);
    expect(hours[9]).toBe(1);

    const days = computeDayOfWeekRows(stamps);
    expect(days.find((d) => d.id === "tue")?.count).toBe(3);
    expect(days.find((d) => d.id === "mon")?.count).toBe(1);
  });
});

describe("disposition aggregates", () => {
  it("builds daily series and totals", () => {
    const dispositions = [
      makeDisposition({ id: "d1", outcome: "blocked" }),
      makeDisposition({
        id: "d2",
        outcome: "bypassed",
        lastEncounterAt: "2026-07-20T12:00:00.000Z",
      }),
      makeDisposition({
        id: "d3",
        outcome: "false_positive",
        lastEncounterAt: "2026-06-01T12:00:00.000Z",
      }),
    ];
    const daily = computeDispositionDailySeries(dispositions, 60, NOW);
    expect(daily).toHaveLength(60);
    const yesterday = daily[58]!;
    expect(yesterday.blocked).toBe(1);
    expect(yesterday.bypassed).toBe(1);

    const totals = computeDispositionTotals(dispositions);
    expect(totals.find((r) => r.id === "blocked")?.count).toBe(1);
    expect(totals.find((r) => r.id === "bypassed")?.count).toBe(1);
    expect(totals.find((r) => r.id === "false_positive")?.count).toBe(1);
  });
});

describe("buildIndicatorInsightsMetrics", () => {
  it("returns empty hasSignal when there is nothing to chart", () => {
    const metrics = buildIndicatorInsightsMetrics({
      indicatorId: "ind_test",
      evidence: [],
      dispositions: [],
      observationTimeline: Array.from({ length: INSIGHTS_WINDOW_DAYS }, () => 0),
      environmentSeen: { inEnvironment: false },
      verdict: { score: 100, completeness: 0.1 },
      totalObservations: 0,
      now: NOW,
    });
    expect(metrics.hasSignal).toBe(false);
    expect(metrics.kpis.peakHourUtc).toBeNull();
  });

  it("marks hasSignal and fills time-of-action series when evidence exists", () => {
    const evidence = [
      makeEvidence({
        assertedAt: "2026-07-21T08:00:00.000Z",
        observedAt: "2026-07-21T08:00:00.000Z",
      }),
    ];
    const metrics = buildIndicatorInsightsMetrics({
      indicatorId: "ind_test",
      evidence,
      dispositions: [makeDisposition()],
      observationTimeline: Array.from({ length: 60 }, (_, i) => (i === 59 ? 1 : 0)),
      environmentSeen: {
        inEnvironment: true,
        firstSeenAt: "2026-07-01T00:00:00.000Z",
        lastSeenAt: "2026-07-21T08:00:00.000Z",
      },
      verdict: { score: 720, completeness: 0.64 },
      totalObservations: 1,
      now: NOW,
    });
    expect(metrics.hasSignal).toBe(true);
    expect(metrics.kpis.score).toBe(720);
    expect(metrics.observationSeries[0]?.values).toHaveLength(60);
    expect(metrics.hourOfDayUtc).toHaveLength(24);
    expect(metrics.dayOfWeekRows).toHaveLength(7);
    expect(metrics.kpis.actionTimestampCount).toBeGreaterThan(0);
    expect(metrics.kpis.peakHourUtc).not.toBeNull();
  });
});

describe("buildIndicatorInsightsExportRows", () => {
  it("flattens KPIs, dispositions, and time-of-action series", () => {
    const metrics = buildIndicatorInsightsMetrics({
      indicatorId: "ind_test",
      evidence: [
        makeEvidence({
          claimType: "network_telemetry",
          observedAt: "2026-07-21T14:00:00.000Z",
        }),
      ],
      dispositions: [makeDisposition()],
      observationTimeline: Array.from({ length: 60 }, (_, i) => (i === 59 ? 2 : 0)),
      environmentSeen: { inEnvironment: true, lastSeenAt: "2026-07-21T08:00:00.000Z" },
      verdict: { score: 500, completeness: 0.5 },
      totalObservations: 2,
      now: NOW,
    });
    const rows = buildIndicatorInsightsExportRows(metrics);
    expect(rows.some((r) => r.series === "kpi" && r.label === "score" && r.value === 500)).toBe(
      true
    );
    expect(
      rows.some(
        (r) =>
          r.series === "observation_volume" && r.dayOffset === "today" && r.value === 2
      )
    ).toBe(true);
    expect(rows.some((r) => r.series === "disposition_totals")).toBe(true);
    expect(rows.some((r) => r.series === "hour_of_day_utc" && r.dayOffset === "14")).toBe(
      true
    );
    expect(rows.some((r) => r.series === "day_of_week_utc")).toBe(true);
    expect(rows.some((r) => r.series === "claim_type_mix")).toBe(false);
    expect(rows.some((r) => r.series === "evidence_asserted")).toBe(false);

    const hourOnly = buildIndicatorInsightsExportRows(metrics, {
      metric: "hour_of_day_utc",
    });
    expect(hourOnly.every((r) => r.series === "hour_of_day_utc")).toBe(true);
    expect(hourOnly).toHaveLength(24);

    const obs7 = buildIndicatorInsightsExportRows(metrics, {
      metric: "observation_volume",
      observationWindowDays: 7,
    });
    expect(obs7).toHaveLength(7);
    expect(obs7.every((r) => r.series === "observation_volume")).toBe(true);
  });
});
