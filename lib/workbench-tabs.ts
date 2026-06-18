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

const PLACEHOLDERS: Record<WorkbenchTabRoot, string> = {
  "/workbench/indicators":
    'Search — value, tag, “internally observed C2”, type:ip, domain …',
  "/workbench/groups": "Search groups — group ID, label, bridge, indicator value …",
  "/workbench/campaigns": "Search campaigns — name, summary, actor …",
  "/workbench/events": "Search events — kind, actor, indicator, case …",
  "/workbench/watchlists": "Search watchlists — name, description, IOC value …",
  "/workbench/cases": "Search cases — title, summary …",
};

const EXAMPLES: Partial<Record<WorkbenchTabRoot, string[]>> = {
  "/workbench/indicators": [
    "internally observed last 24h",
    "phishing infrastructure",
    "mass scanners",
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
