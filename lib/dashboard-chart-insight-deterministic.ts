import type { ChartInsightPayload, ChartInsightResult } from "./dashboard-chart-insight-types";

export function deterministicChartInsight(payload: ChartInsightPayload): string {
  const { kind, windowDays, facts } = payload;

  switch (kind) {
    case "daily_volume": {
      const total = facts.total as number;
      const avg = facts.dailyAverage as number;
      const peak = facts.peakCount as number;
      const peakDay = facts.peakDay as string;
      const trend = facts.trend as string;
      if (total === 0) {
        return `No new indicators arrived in the last ${windowDays} days.`;
      }
      return `Averaged ${avg} arrivals per day (${total} total). Peak was ${peak} ${peakDay}; volume is ${trend} across the window.`;
    }
    case "stacked_activity": {
      const total = facts.total as number;
      const top = facts.topActivityClass as string | null;
      const share = facts.topActivitySharePct as number;
      const trend = facts.trend as string;
      if (total === 0) {
        return `No activity-class breakdown in this ${windowDays}-day window.`;
      }
      return top
        ? `${top} led arrivals at ${share}% of ${total} indicators; daily volume is ${trend}.`
        : `Daily activity mix totals ${total} indicators with a ${trend} trend.`;
    }
    case "multi_metric": {
      const metrics = facts.metrics as Array<{ label: string; total: number; trend: string }>;
      const leader = facts.leadingMetric as string | null;
      if (!metrics.length) return "No signal metrics in this window.";
      const rising = metrics.filter((m) => m.trend === "rising").map((m) => m.label);
      const parts = [
        leader ? `${leader} contributed the most volume` : null,
        rising.length ? `${rising.join(", ")} ${rising.length === 1 ? "is" : "are"} rising` : null,
      ].filter(Boolean);
      return parts.join("; ") + ".";
    }
    case "period_delta": {
      const gain = facts.biggestGain as { label: string; delta: number } | undefined;
      const drop = facts.biggestDrop as { label: string; delta: number } | undefined;
      if (!gain && !drop) return "No period-over-period comparison available.";
      const parts: string[] = [];
      if (gain && gain.delta > 0) parts.push(`${gain.label} up ${gain.delta} vs prior ${windowDays}d`);
      if (drop && drop.delta < 0) parts.push(`${drop.label} down ${Math.abs(drop.delta)}`);
      return parts.join("; ") + ".";
    }
    case "ranked_bar": {
      const top = facts.topLabel as string | null;
      const count = facts.topCount as number;
      const share = facts.topSharePct as number;
      const total = facts.total as number;
      if (!top || total === 0) return "No ranked entries in this window.";
      return `${top} leads with ${count} (${share}% of ${total} total).`;
    }
    case "type_mix": {
      const type = facts.dominantType as string | null;
      const share = facts.dominantSharePct as number;
      const total = facts.total as number;
      if (!type || total === 0) return "No type mix in this window.";
      return `${type.replace(/_/g, " ")} dominates at ${share}% of ${total} arrivals.`;
    }
    case "forecast": {
      const direction = facts.direction as string;
      const change = facts.projectedChange as number;
      const projectDays = facts.projectDays as number;
      const last = facts.lastObserved as number;
      const end = facts.projectedEnd as number;
      if (direction === "flat") {
        return `Linear trend is flat over the next ${projectDays} days (around ${last} per day).`;
      }
      return `Volume trends ${direction} — from ${last} today to about ${end} in ${projectDays} days (${change >= 0 ? "+" : ""}${change}).`;
    }
    case "disposition": {
      const decided = facts.decided as number;
      const blockRate = facts.blockRatePct as number;
      const bypassed = facts.bypassed as number;
      const bypassTrend = facts.bypassTrend as string;
      if (decided === 0) return "No disposition decisions recorded in this window.";
      return `Block rate ${blockRate}% across ${decided} decisions; ${bypassed} bypasses with a ${bypassTrend} bypass trend.`;
    }
    default:
      return "Chart data is available — hover for per-day values.";
  }
}

export function deterministicChartInsightResult(
  payload: ChartInsightPayload
): ChartInsightResult {
  return {
    insight: deterministicChartInsight(payload),
    source: "deterministic",
    configured: false,
  };
}
