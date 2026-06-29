export const WORKBENCH_TAB_ROOTS = [
  "/workbench/indicators",
  "/workbench/groups",
  "/workbench/campaigns",
  "/workbench/events",
  "/workbench/watchlists",
  "/workbench/cases",
] as const;

export type WorkbenchTabRoot = (typeof WORKBENCH_TAB_ROOTS)[number];

export const WORKBENCH_TABS: { href: WorkbenchTabRoot; label: string }[] = [
  { href: "/workbench/indicators", label: "Indicators" },
  { href: "/workbench/groups", label: "Groups" },
  { href: "/workbench/campaigns", label: "Campaigns" },
  { href: "/workbench/events", label: "Events" },
  { href: "/workbench/watchlists", label: "Watchlists" },
  { href: "/workbench/cases", label: "Cases" },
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
  "/workbench/groups": "Infrastructure clusters with internal observations…",
  "/workbench/campaigns": "Phishing campaigns tied to NOBELIUM…",
  "/workbench/events": "Indicators enriched today…",
  "/workbench/watchlists": "Finance sector watchlist…",
  "/workbench/cases": "Open cases about credential harvesting…",
};

const EXAMPLES: Partial<Record<WorkbenchTabRoot, string[]>> = {
  "/workbench/indicators": [
    "C2 we saw in our network last week",
    "high severity phishing domains",
    "critical IPs without mass scanners",
  ],
  "/workbench/groups": ["TLS", "internal", "APT29"],
  "/workbench/campaigns": ["phish", "NOBELIUM", "credential"],
  "/workbench/events": ["enriched", "case created", "submitted"],
};

export function workbenchSearchPlaceholder(pathname: string): string {
  return PLACEHOLDERS[workbenchTabPath(pathname)];
}

export function workbenchExampleQueries(pathname: string): string[] {
  return EXAMPLES[workbenchTabPath(pathname)] ?? [];
}

export type WorkbenchEntityTab = Exclude<WorkbenchTabRoot, "/workbench/indicators">;

export function isWorkbenchEntityTab(tab: WorkbenchTabRoot): tab is WorkbenchEntityTab {
  return tab !== "/workbench/indicators";
}

const ENTITY_TAB_LABEL: Record<WorkbenchEntityTab, string> = {
  "/workbench/groups": "indicator groups (clusters)",
  "/workbench/campaigns": "threat campaigns",
  "/workbench/events": "platform audit events",
  "/workbench/watchlists": "watchlists",
  "/workbench/cases": "investigation cases",
};

export function workbenchEntityTabLabel(tab: WorkbenchEntityTab): string {
  return ENTITY_TAB_LABEL[tab];
}
