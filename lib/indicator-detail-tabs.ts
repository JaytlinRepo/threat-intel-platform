export type IndicatorTab =
  | "overview"
  | "associations"
  | "intelligence"
  | "activity"
  | "insights"
  | "reports"
  | "splunk";

export const INDICATOR_TABS: { id: IndicatorTab; label: string }[] = [
  { id: "overview", label: "Summary" },
  { id: "associations", label: "Associations" },
  { id: "intelligence", label: "Intel" },
  { id: "activity", label: "Activity" },
  { id: "insights", label: "Insights" },
  { id: "reports", label: "Reports" },
  { id: "splunk", label: "Splunk" },
];

const INDICATOR_TAB_IDS = new Set(INDICATOR_TABS.map((t) => t.id));

export function parseIndicatorTab(value: string | null | undefined): IndicatorTab | null {
  if (!value) return null;
  return INDICATOR_TAB_IDS.has(value as IndicatorTab) ? (value as IndicatorTab) : null;
}

export function indicatorTabLabel(tab: IndicatorTab): string {
  return INDICATOR_TABS.find((t) => t.id === tab)?.label ?? tab;
}
