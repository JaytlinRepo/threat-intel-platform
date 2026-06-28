export type EntityKind = "indicator" | "threat_group" | "cluster" | "vulnerability";

export function entityHref(kind: EntityKind, id: string): string {
  switch (kind) {
    case "indicator":
      return `/workbench/indicators/${id}`;
    case "threat_group":
      return `/intelligence/threat-groups/${id}`;
    case "cluster":
      return `/workbench/groups?selected=${encodeURIComponent(id)}`;
    case "vulnerability":
      return `/intelligence/vulnerabilities/${id}`;
  }
}

export const ENTITY_OVERLAY_LABEL: Record<EntityKind, string> = {
  indicator: "Indicator",
  threat_group: "Threat actor",
  cluster: "Group",
  vulnerability: "Vulnerability",
};
