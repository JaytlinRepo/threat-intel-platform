// Forecast — simple linear regression with a confidence band, used by the
// Trends dashboard. The design doc §10.3 says "forecasting via visualization,
// not narrative": the chart draws the trend; the analyst interprets. We model
// what's defensible (least-squares trend + Student-t prediction interval) and
// nothing more.
//
// Pure helper. No store reads. No side effects. Tested by tests/forecast.test.ts.

export interface ForecastPoint {
  /** 0-indexed day relative to series[0]. Historical points keep their input value. */
  day: number;
  /** Observed value (historical) or projected value (future). */
  value: number;
  /** True for projected points only; false for historical. */
  projected: boolean;
  /** 95% prediction-interval bounds. For historical points equal to value. */
  low: number;
  high: number;
}

export interface ForecastResult {
  /** Historical + projected points, day-indexed and in order. */
  points: ForecastPoint[];
  /** Slope of the fitted line (units per day). */
  slope: number;
  /** Intercept of the fitted line. */
  intercept: number;
  /** Standard error of the regression — drives the confidence band. */
  standardError: number;
}

/**
 * Fit a least-squares line to `historical` and project `projectDays` ahead.
 * Confidence band uses the residual standard error scaled by Student-t for
 * a 95% interval — adequate for the prototype's data sizes.
 *
 * The historical series must have at least 2 points; fewer returns a flat
 * projection at the single value (or zero for an empty input).
 *
 * Pass `options.min` (e.g. 0 for a count series like indicators/day) to floor
 * the projected line and its band — linear extrapolation of a downward trend
 * would otherwise dip below zero, which is meaningless for a count.
 */
export function forecastSeries(
  historical: number[],
  projectDays: number,
  options: { min?: number } = {}
): ForecastResult {
  const clamp = (v: number) => (options.min === undefined ? v : Math.max(options.min, v));

  if (historical.length === 0) {
    const points: ForecastPoint[] = [];
    for (let i = 0; i < projectDays; i++) {
      points.push({ day: i, value: 0, projected: true, low: 0, high: 0 });
    }
    return { points, slope: 0, intercept: 0, standardError: 0 };
  }

  if (historical.length === 1) {
    const v = historical[0];
    const points: ForecastPoint[] = [
      { day: 0, value: v, projected: false, low: v, high: v },
    ];
    for (let i = 1; i <= projectDays; i++) {
      points.push({ day: i, value: v, projected: true, low: v, high: v });
    }
    return { points, slope: 0, intercept: v, standardError: 0 };
  }

  const n = historical.length;
  const xs = historical.map((_, i) => i);
  const ys = historical;

  const meanX = sum(xs) / n;
  const meanY = sum(ys) / n;
  const ssxx = sum(xs.map((x) => (x - meanX) ** 2));
  const ssxy = sum(xs.map((x, i) => (x - meanX) * (ys[i] - meanY)));

  const slope = ssxx === 0 ? 0 : ssxy / ssxx;
  const intercept = meanY - slope * meanX;

  const residuals = ys.map((y, i) => y - (slope * xs[i] + intercept));
  const standardError =
    n > 2 ? Math.sqrt(sum(residuals.map((r) => r * r)) / (n - 2)) : 0;

  // 95% prediction interval — t-multiplier ~2 for typical N here. Widens with
  // distance from the historical mean (standard textbook prediction band).
  const tMultiplier = 1.96;

  const points: ForecastPoint[] = historical.map((y, i) => ({
    day: i,
    value: y,
    projected: false,
    low: y,
    high: y,
  }));

  for (let k = 1; k <= projectDays; k++) {
    const x = n - 1 + k;
    const predicted = slope * x + intercept;
    const seFactor = ssxx === 0 ? 1 : Math.sqrt(1 + 1 / n + (x - meanX) ** 2 / ssxx);
    const halfBand = tMultiplier * standardError * seFactor;
    points.push({
      day: x,
      value: clamp(predicted),
      projected: true,
      low: clamp(predicted - halfBand),
      high: clamp(predicted + halfBand),
    });
  }

  return { points, slope, intercept, standardError };
}

function sum(values: number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}
