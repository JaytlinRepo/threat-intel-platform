export type IndicatorTab = "overview" | "associations" | "intelligence" | "activity" | "splunk";

export const INDICATOR_TABS: { id: IndicatorTab; label: string }[] = [
  { id: "overview", label: "Summary" },
  { id: "associations", label: "Associations" },
  { id: "intelligence", label: "Evidence" },
  { id: "activity", label: "Activity" },
  { id: "splunk", label: "Splunk" },
];
