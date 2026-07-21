export function axisLabelsForWindow(windowDays: number): string[] {
  if (windowDays <= 7) return ["7d ago", "5d", "3d", "1d", "today"];
  if (windowDays >= 90) return ["90d ago", "60d", "30d", "1w", "today"];
  if (windowDays >= 60) return ["60d ago", "45d", "30d", "2w", "today"];
  return ["30d ago", "3w", "2w", "1w", "today"];
}

export function formatChartTick(value: number): string {
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (Number.isInteger(value)) return value.toString();
  return value.toFixed(1);
}
