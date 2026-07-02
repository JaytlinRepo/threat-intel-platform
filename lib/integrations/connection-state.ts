import type { Integration } from "@/lib/types";
import { BRAND_NAME } from "@/lib/brand";

/** Customer-facing connection state — no operational health semantics. */
export type CustomerConnectionState = "setup_needed" | "paused" | "connected" | "sharing";

export function customerConnectionState(integration: Integration): CustomerConnectionState {
  if (!integration.authConfigured) return "setup_needed";
  if (integration.status === "paused") return "paused";

  const hasRecentActivity =
    integration.pushCount24h > 0 ||
    integration.pullCount24h > 0 ||
    Boolean(integration.lastPushAt || integration.lastPullAt);

  if (hasRecentActivity) return "sharing";
  return "connected";
}

export function customerConnectionLabel(state: CustomerConnectionState): string {
  switch (state) {
    case "setup_needed":
      return "Finish setup";
    case "paused":
      return "Paused";
    case "sharing":
      return "Sharing data";
    case "connected":
      return "Connected";
  }
}

export function customerOutcomeLine(integration: Integration): string | null {
  const state = customerConnectionState(integration);
  if (state === "setup_needed") {
    return "Add credentials to connect your environment.";
  }
  if (state === "paused") {
    return "Paused — resume when you're ready to share indicators again.";
  }

  const lastAt = integration.lastPullAt || integration.lastPushAt;
  const push = integration.pushCount24h;
  const pull = integration.pullCount24h;

  if (push > 0 || pull > 0) {
    const parts: string[] = [];
    if (push > 0) parts.push(`${push.toLocaleString()} pushed this week`);
    if (pull > 0) parts.push(`${pull.toLocaleString()} pulled this week`);
    return parts.join(" · ");
  }

  if (lastAt) {
    return `Connected — ${BRAND_NAME} is managing sync in the background.`;
  }

  return `Connected — ${BRAND_NAME} will start sharing once indicators flow.`;
}
