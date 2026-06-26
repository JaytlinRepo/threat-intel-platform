export type IndicatorTab =
  | "overview"
  | "associations"
  | "intelligence"
  | "activity"
  | "reports"
  | "splunk";

export const INDICATOR_TABS: { id: IndicatorTab; label: string }[] = [
  { id: "overview", label: "Summary" },
  { id: "associations", label: "Associations" },
  { id: "intelligence", label: "Intel" },
  { id: "activity", label: "Activity" },
  { id: "reports", label: "Reports" },
  { id: "splunk", label: "Splunk" },
];
