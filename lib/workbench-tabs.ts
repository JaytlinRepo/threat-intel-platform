export const WORKBENCH_TAB_ROOTS = [
  "/workbench/indicators",
  "/workbench/groups",
  "/workbench/campaigns",
  "/workbench/events",
  "/workbench/cases",
] as const;

export type WorkbenchTabRoot = (typeof WORKBENCH_TAB_ROOTS)[number];

export const WORKBENCH_TABS: { href: WorkbenchTabRoot; label: string }[] = [
  { href: "/workbench/indicators", label: "Indicators" },
  { href: "/workbench/groups", label: "Groups" },
  { href: "/workbench/campaigns", label: "Campaigns" },
  { href: "/workbench/events", label: "Events" },
  { href: "/workbench/cases", label: "Resolutions" },
];

/** Resolve the tab root for the current pathname (detail routes stay on their tab). */
export function workbenchTabPath(pathname: string): WorkbenchTabRoot {
  for (const root of WORKBENCH_TAB_ROOTS) {
    if (pathname === root || pathname.startsWith(`${root}/`)) return root;
  }
  if (pathname.startsWith("/workbench/search")) return "/workbench/indicators";
  return "/workbench/indicators";
}

export function workbenchTabHref(path: WorkbenchTabRoot, q?: string): string {
  const trimmed = q?.trim();
  if (!trimmed) return path;
  return `${path}?q=${encodeURIComponent(trimmed)}`;
}

/** Open a case in the workbench list + detail panel (`?selected=` is the canonical route). */
export function workbenchCaseHref(caseId: string): string {
  return `/workbench/cases?selected=${encodeURIComponent(caseId)}`;
}

const PLACEHOLDERS: Record<WorkbenchTabRoot, string> = {
  "/workbench/indicators":
    "High-severity C2 IPs we saw in our network last week…",
  "/workbench/groups": "Bulk or report submissions from last week…",
  "/workbench/campaigns": "Phishing campaigns tied to NOBELIUM…",
  "/workbench/events": "Indicators enriched today…",
  "/workbench/cases": "Open cases about credential harvesting…",
};

const EXAMPLES: Partial<Record<WorkbenchTabRoot, string[]>> = {
  "/workbench/indicators": [
    "C2 we saw in our network last week",
    "high severity phishing domains",
    "critical IPs without mass scanners",
  ],
  "/workbench/groups": ["report", "bulk", "partner"],
  "/workbench/campaigns": ["phish", "NOBELIUM", "credential"],
  "/workbench/events": ["enriched", "case created", "submitted"],
};

export function workbenchSearchPlaceholder(pathname: string): string {
  return PLACEHOLDERS[workbenchTabPath(pathname)];
}

export function workbenchExampleQueries(pathname: string): string[] {
  return EXAMPLES[workbenchTabPath(pathname)] ?? [];
}

/** Entity inventory tabs that participate in list-query filtering. */
export type WorkbenchEntityTab = Exclude<WorkbenchTabRoot, "/workbench/indicators">;

export function isWorkbenchEntityTab(tab: WorkbenchTabRoot): tab is WorkbenchEntityTab {
  return tab !== "/workbench/indicators";
}

const ENTITY_TAB_LABEL: Record<WorkbenchEntityTab, string> = {
  "/workbench/groups": "co-arrival groups (bulk or report)",
  "/workbench/campaigns": "threat campaigns",
  "/workbench/events": "platform audit events",
  "/workbench/cases": "investigation cases",
};

export function workbenchEntityTabLabel(tab: WorkbenchEntityTab): string {
  return ENTITY_TAB_LABEL[tab];
}
