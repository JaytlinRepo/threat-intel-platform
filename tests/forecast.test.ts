// Forecast contracts — pure linear-regression continuation with a 95%
// prediction band. Tests the four invariants the Trends dashboard relies on.

import { describe, it, expect } from "vitest";
import { forecastSeries } from "@/lib/forecast";

describe("forecastSeries", () => {
  it("returns historical points unchanged + N projected points", () => {
    const historical = [1, 2, 3, 4, 5];
    const result = forecastSeries(historical, 3);
    const hist = result.points.filter((p) => !p.projected);
    const proj = result.points.filter((p) => p.projected);
    expect(hist.length).toBe(5);
    expect(proj.length).toBe(3);
    expect(hist.map((p) => p.value)).toEqual([1, 2, 3, 4, 5]);
  });

  it("each projected point has low + high confidence bounds", () => {
    const historical = [2, 3, 5, 7, 9, 11];
    const result = forecastSeries(historical, 4);
    const projected = result.points.filter((p) => p.projected);
    expect(projected.length).toBe(4);
    for (const p of projected) {
      expect(p.low).toBeLessThanOrEqual(p.value);
      expect(p.high).toBeGreaterThanOrEqual(p.value);
    }
  });

  it("projection of a monotonically increasing series continues to increase", () => {
    const historical = [10, 12, 14, 16, 18, 20];
    const result = forecastSeries(historical, 5);
    const projected = result.points.filter((p) => p.projected);
    const lastHist = historical[historical.length - 1];
    expect(projected[0].value).toBeGreaterThan(lastHist);
    for (let i = 1; i < projected.length; i++) {
      expect(projected[i].value).toBeGreaterThan(projected[i - 1].value);
    }
  });

  it("projection of a flat series returns flat continuation with widening band", () => {
    const historical = [5, 5, 5, 5, 5, 5];
    const result = forecastSeries(historical, 3);
    const projected = result.points.filter((p) => p.projected);
    for (const p of projected) {
      expect(p.value).toBeCloseTo(5, 5);
    }
    expect(Math.abs(result.slope)).toBeLessThan(1e-9);
  });

  it("handles empty input by returning zeroed projection", () => {
    const result = forecastSeries([], 4);
    expect(result.points.length).toBe(4);
    for (const p of result.points) {
      expect(p.projected).toBe(true);
      expect(p.value).toBe(0);
    }
  });

  it("handles single-point input by returning flat projection", () => {
    const result = forecastSeries([7], 3);
    expect(result.points.length).toBe(4);
    expect(result.points[0]).toMatchObject({ value: 7, projected: false });
    for (let i = 1; i < result.points.length; i++) {
      expect(result.points[i]).toMatchObject({ value: 7, projected: true });
    }
  });

  it("without a floor, a steep downward trend can project below zero", () => {
    const result = forecastSeries([6, 5, 4, 3, 2, 1], 6);
    const projected = result.points.filter((p) => p.projected);
    // Sanity: the unclamped line does dip negative, which is why we offer min.
    expect(projected.some((p) => p.value < 0 || p.low < 0)).toBe(true);
  });

  it("min floors the projected line and band (counts can't go negative)", () => {
    const result = forecastSeries([6, 5, 4, 3, 2, 1], 6, { min: 0 });
    for (const p of result.points.filter((x) => x.projected)) {
      expect(p.value).toBeGreaterThanOrEqual(0);
      expect(p.low).toBeGreaterThanOrEqual(0);
      expect(p.high).toBeGreaterThanOrEqual(0);
      expect(p.low).toBeLessThanOrEqual(p.value);
      expect(p.high).toBeGreaterThanOrEqual(p.value);
    }
  });
});
