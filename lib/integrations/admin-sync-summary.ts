import type { IntegrationSyncEvent } from "@/lib/types";
import { relativeTime } from "@/lib/utils";

/** Admin-only last-sync line for connector list tiles. */
export function adminLastSyncLine(
  integrationId: string,
  events: IntegrationSyncEvent[]
): string | null {
  const last = events
    .filter((e) => e.integrationId === integrationId)
    .sort((a, b) => (a.at < b.at ? 1 : -1))[0];

  if (!last) return null;

  const when = relativeTime(last.at);
  const direction = last.direction === "pull" ? "Pull" : "Push";

  if (last.outcome === "failure") {
    return `Last sync failed ${when} · ${direction}`;
  }
  if (last.outcome === "partial") {
    const count =
      last.recordCount != null ? ` · ${last.recordCount.toLocaleString()} records` : "";
    return `Last sync partial ${when} · ${direction}${count}`;
  }

  const count =
    last.recordCount != null ? ` · ${last.recordCount.toLocaleString()} records` : "";
  return `Last sync ${when} · ${direction}${count}`;
}

export const PROFILE_ADMIN_INTEGRATIONS_MESSAGE =
  "Connectors, sync health, and integration configuration are tenant admin only.";
