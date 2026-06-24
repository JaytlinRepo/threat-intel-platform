import { describe, expect, it } from "vitest";
import { deterministicChartInsight } from "@/lib/dashboard-chart-insight-deterministic";
import {
  dailyVolumeInsightPayload,
  dispositionInsightPayload,
  forecastInsightPayload,
  multiMetricInsightPayload,
  periodDeltaInsightPayload,
  rankedBarInsightPayload,
  stackedActivityInsightPayload,
  typeMixInsightPayload,
} from "@/lib/dashboard-chart-insight-facts";
import { forecastSeries } from "@/lib/forecast";

describe("deterministicChartInsight", () => {
  it("summarizes daily volume with peak and trend", () => {
    const payload = dailyVolumeInsightPayload([2, 4, 6, 3], "New per day", 4);
    const text = deterministicChartInsight(payload);
    expect(text).toContain("6");
    expect(text).toContain("total");
  });

  it("handles empty daily volume", () => {
    const payload = dailyVolumeInsightPayload([0, 0, 0], "Empty", 3);
    expect(deterministicChartInsight(payload)).toContain("No new indicators");
  });

  it("summarizes ranked bar leader", () => {
    const payload = rankedBarInsightPayload(
      [
        { id: "a", label: "APT29", count: 12 },
        { id: "b", label: "Lazarus", count: 4 },
      ],
      "Top actors",
      7
    );
    const text = deterministicChartInsight(payload);
    expect(text).toContain("APT29");
    expect(text).toContain("12");
  });

  it("summarizes type mix dominance", () => {
    const payload = typeMixInsightPayload(
      {
        ip: 10,
        domain: 2,
        url: 0,
        hash_sha256: 0,
        hash_md5: 0,
        email: 0,
      },
      "Type mix",
      7
    );
    expect(deterministicChartInsight(payload)).toContain("ip");
  });

  it("summarizes period delta gains and drops", () => {
    const payload = periodDeltaInsightPayload(
      [
        { label: "New", current: 20, prior: 10, delta: 10 },
        { label: "Scored", current: 5, prior: 12, delta: -7 },
      ],
      "Period compare",
      30
    );
    const text = deterministicChartInsight(payload);
    expect(text).toContain("New up 10");
    expect(text).toContain("Scored down 7");
  });

  it("summarizes multi-metric leaders", () => {
    const payload = multiMetricInsightPayload(
      [
        { id: "new", label: "New", values: [1, 2, 8, 9] },
        { id: "scored", label: "Scored", values: [1, 1, 1, 1] },
      ],
      "Signals",
      4
    );
    const text = deterministicChartInsight(payload);
    expect(text).toContain("New");
  });

  it("summarizes stacked activity", () => {
    const payload = stackedActivityInsightPayload(
      {
        windowDays: 3,
        segments: [
          { id: "malware", label: "Malware", color: "#fff", values: [2, 3, 1] },
          { id: "phish", label: "Phishing", color: "#ccc", values: [1, 0, 2] },
        ],
      },
      "Activity mix"
    );
    expect(deterministicChartInsight(payload)).toContain("Malware");
  });

  it("summarizes forecast direction", () => {
    const forecast = forecastSeries([1, 2, 3, 4, 5, 6], 7);
    const payload = forecastInsightPayload(forecast, "Volume", 6, 7);
    const text = deterministicChartInsight(payload);
    expect(text).toMatch(/upward|flat|downward/i);
  });

  it("summarizes disposition block rate", () => {
    const payload = dispositionInsightPayload(
      [
        { blocked: 8, bypassed: 2, falsePositive: 1, noEncounter: 0 },
        { blocked: 6, bypassed: 1, falsePositive: 0, noEncounter: 1 },
      ],
      2
    );
    const text = deterministicChartInsight(payload);
    expect(text).toContain("Block rate");
    expect(text).toContain("bypass");
  });
});
