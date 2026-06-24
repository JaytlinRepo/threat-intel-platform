export type ChartInsightKind =
  | "daily_volume"
  | "stacked_activity"
  | "multi_metric"
  | "period_delta"
  | "ranked_bar"
  | "type_mix"
  | "forecast"
  | "disposition";

export interface ChartInsightPayload {
  kind: ChartInsightKind;
  label: string;
  windowDays: number;
  facts: Record<string, unknown>;
}

export type ChartInsightSource = "azure" | "deterministic";

export interface ChartInsightResult {
  insight: string;
  source: ChartInsightSource;
  configured: boolean;
}
