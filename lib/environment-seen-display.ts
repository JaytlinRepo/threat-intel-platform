import { relativeTime } from "@/lib/utils";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";

/** Tooltip for environment timing — excludes vendor/global threat feeds. */
export const ENVIRONMENT_SEEN_TOOLTIP =
  "Earliest and latest observation in your network from internal SIEM, EDR, or connector pulls — not vendor threat feeds or when the IOC was submitted here.";

export function environmentSeenScopeLabel(hubView: boolean): string {
  return hubView ? "Across all partner workspaces" : "In your workspace";
}

export function formatEnvironmentSeenRange(seen: IndicatorEnvironmentSeen): string | null {
  if (!seen.inEnvironment) return null;
  if (seen.firstSeenAt && seen.lastSeenAt) {
    return `${relativeTime(seen.firstSeenAt)} → ${relativeTime(seen.lastSeenAt)}`;
  }
  if (seen.lastSeenAt) return relativeTime(seen.lastSeenAt);
  if (seen.firstSeenAt) return relativeTime(seen.firstSeenAt);
  return null;
}
