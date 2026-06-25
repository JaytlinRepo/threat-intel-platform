import { can } from "@/lib/rbac";
import type { Integration, Role } from "@/lib/types";

/** Flip to false before release — tab should only appear when Splunk ES is integrated. */
export const SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING = true;

export function splunkIntegrationsForQuery(integrations: Integration[]): Integration[] {
  return integrations.filter(
    (i) => i.kind === "splunk_es" && i.authConfigured && i.status !== "paused"
  );
}

export function showSplunkQueryTab(role: Role, integrations: Integration[]): boolean {
  if (!can(role, "indicator.read")) return false;
  if (SPLUNK_TAB_ALWAYS_VISIBLE_FOR_TESTING) return true;
  return splunkIntegrationsForQuery(integrations).length > 0;
}
