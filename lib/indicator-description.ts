import type { Campaign, Indicator, ThreatGroup } from "./types";

/** Display text for the indicator overview — stored description or a short fallback. */
export function indicatorDescription(
  indicator: Indicator,
  threatGroups: ThreatGroup[] = [],
  campaigns: Campaign[] = []
): string {
  if (indicator.description?.trim()) return indicator.description.trim();

  const activity = indicator.activityClass.replace(/_/g, " ");
  const actors = indicator.threatGroupIds
    .map((id) => threatGroups.find((g) => g.id === id)?.canonicalName)
    .filter(Boolean);
  const camps = indicator.campaignIds
    .map((id) => campaigns.find((c) => c.id === id)?.name)
    .filter(Boolean);

  const parts = [
    `${indicator.type.toUpperCase()} ${indicator.value} tracked as ${activity} activity.`,
  ];
  if (actors.length > 0) {
    parts.push(`Attributed to ${actors.join(", ")}.`);
  }
  if (camps.length > 0) {
    parts.push(`Linked to campaign${camps.length === 1 ? "" : "s"} ${camps.join(", ")}.`);
  }
  if (indicator.internalObservation) {
    parts.push(
      `Observed internally${indicator.internalObservationCount ? ` (${indicator.internalObservationCount} encounters)` : ""}.`
    );
  }
  if (indicator.isMassScanner) {
    parts.push("Classified as a mass scanner — relevance is suppressed unless internally observed.");
  }
  return parts.join(" ");
}
