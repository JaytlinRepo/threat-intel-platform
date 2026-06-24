import { can } from "@/lib/rbac";
import type { Integration, Role } from "@/lib/types";

export function splunkIntegrationsForQuery(integrations: Integration[]): Integration[] {
  return integrations.filter(
    (i) => i.kind === "splunk_es" && i.authConfigured && i.status !== "paused"
  );
}

export function showSplunkQueryTab(role: Role, integrations: Integration[]): boolean {
  return can(role, "indicator.read") && splunkIntegrationsForQuery(integrations).length > 0;
}
