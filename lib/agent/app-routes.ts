import { ENTERPRISE_LOOKUP_PATH, enterpriseLookupHref } from "@/lib/enterprise-lookup/paths";
import { extractRawIocCandidate } from "@/lib/agent/indicator-resolve";
import { WORKBENCH_TABS, type WorkbenchTabRoot } from "@/lib/workbench-tabs";
import { interpret, isEmptyStructuredQuery, renderQuery } from "@/lib/search-query";

const NAV_VERB_RE =
  /\b(show|see|view|open|pull up|bring up|go to|navigate|take me to|list|find|search|look at|display)\b/i;

export function hasNavigationIntent(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    NAV_VERB_RE.test(question) ||
    /\blast \d+ days?\b/.test(lower) ||
    /\b(last|past|this) week\b/.test(lower) ||
    /\btoday\b/.test(lower) ||
    /\brecent(ly)?\b/.test(lower) ||
    /\b(right now|happening now|what'?s happening)\b/.test(lower)
  );
}

function tabPhrases(tab: WorkbenchTabRoot): string[] {
  const base = tab.split("/").pop() ?? "";
  const aliases: Partial<Record<WorkbenchTabRoot, string[]>> = {
    "/workbench/indicators": ["indicators", "indicator", "iocs", "ioc"],
    "/workbench/events": ["platform events", "platform event", "events", "event"],
    "/workbench/watchlists": ["watchlists", "watch lists", "watchlist"],
    "/workbench/groups": ["groups", "group", "indicator groups"],
  };
  const singular = base.replace(/s$/, "");
  return [...new Set([base, singular, ...(aliases[tab] ?? [])])];
}

function isSimpleTabNavigation(question: string, tab: WorkbenchTabRoot): boolean {
  const lower = question.toLowerCase().trim();
  for (const name of tabPhrases(tab)) {
    const tabPattern = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(
        `^(show|see|view|open|go to|take me to|navigate to|display|list)\\s+(me\\s+)?(the\\s+)?${tabPattern}\\s*$`,
        "i"
      ),
      new RegExp(`^(the\\s+)?${tabPattern}\\s*$`, "i"),
      new RegExp(
        `^(i\\s+)?(want|need)\\s+to\\s+see\\s+(all\\s+)?(the\\s+)?${tabPattern}\\s*$`,
        "i"
      ),
      new RegExp(
        `^(show|see|view|list|display)\\s+(me\\s+)?(all\\s+)?(the\\s+)?${tabPattern}\\s*$`,
        "i"
      ),
    ];
    for (const pattern of patterns) {
      if (pattern.test(lower)) return true;
    }
  }
  return false;
}

function hasStructuralWorkbenchFilters(query: ReturnType<typeof interpret>["query"]): boolean {
  return (
    query.types.length > 0 ||
    query.activities.length > 0 ||
    query.sourceCategories.length > 0 ||
    query.states.length > 0 ||
    query.threatGroupIds.length > 0 ||
    query.tags.length > 0 ||
    query.internalOnly === true ||
    query.massScanner !== undefined ||
    query.scoreMin !== undefined ||
    query.scoreMax !== undefined ||
    query.observedWithinDays !== undefined
  );
}

/** False when NL was misread as a literal value: search for the whole phrase. */
function isMisboundNavigationPhrase(question: string, interpretation: ReturnType<typeof interpret>): boolean {
  const { query, confidence } = interpretation;
  if (!query.text || hasStructuralWorkbenchFilters(query)) return false;

  const q = question.toLowerCase().replace(/\s+/g, " ").trim();
  const text = query.text.toLowerCase().trim();
  if (confidence === "low" && text.length >= q.length * 0.5) return true;
  if (q === text || q.includes(text)) return true;
  return false;
}

function hasMeaningfulWorkbenchQuery(question: string): boolean {
  const interpretation = interpret(question);
  const rendered = renderQuery(interpretation.query);
  if (isEmptyStructuredQuery(interpretation.query) || !rendered) return false;
  if (isMisboundNavigationPhrase(question, interpretation)) return false;
  if (
    /^value:(?:(?:search|filter|query)\s+)?(?:indicators?|search|filter|query)$/i.test(
      rendered.trim()
    )
  ) {
    return false;
  }
  return true;
}

export interface AppNavTarget {
  href: string;
  label: string;
}

function workbenchTabLabel(tab: string): string {
  return WORKBENCH_TABS.find((entry) => entry.href === tab)?.label ?? tab.split("/").pop() ?? "workbench";
}

export function detectWorkbenchTab(question: string): WorkbenchTabRoot {
  const lower = question.toLowerCase();
  if (/\bcases?\b/.test(lower)) return "/workbench/cases";
  if (/\bcampaigns?\b/.test(lower)) return "/workbench/campaigns";
  if (/\b(watchlists?|watch lists?)\b/.test(lower)) return "/workbench/watchlists";
  if (/\b(events?|platform events?)\b/.test(lower)) return "/workbench/events";
  if (/\bgroups?\b/.test(lower) && !/\bclusters?\b/.test(lower)) return "/workbench/groups";
  return "/workbench/indicators";
}

function detectWorkbenchTabFromMention(question: string): WorkbenchTabRoot | null {
  const lower = question.toLowerCase();
  if (/\bcases?\b/.test(lower)) return "/workbench/cases";
  if (/\bcampaigns?\b/.test(lower)) return "/workbench/campaigns";
  if (/\b(watchlists?|watch lists?)\b/.test(lower)) return "/workbench/watchlists";
  if (/\b(events?|platform events?)\b/.test(lower)) return "/workbench/events";
  if (/\bgroups?\b/.test(lower) && !/\bclusters?\b/.test(lower)) return "/workbench/groups";
  if (
    /\bindicators?\b/.test(lower) &&
    !/\b(threat actors?|threat groups?|intel(igence)?)\b/.test(lower)
  ) {
    return "/workbench/indicators";
  }
  if (/\bworkbench\b/.test(lower)) return detectWorkbenchTab(question);
  return null;
}

/** True when the user wants a filtered workbench query, not just a page. */
export function shouldUseWorkbenchSearch(question: string): boolean {
  const workbenchTab = detectWorkbenchTabFromMention(question);
  if (workbenchTab && isSimpleTabNavigation(question, workbenchTab)) {
    return false;
  }

  const lower = question.toLowerCase();
  if (/\b(search|filter|query|matching|where|with tag|tagged|containing|find all)\b/.test(lower)) {
    return hasMeaningfulWorkbenchQuery(question);
  }
  if (/\blast \d+ days?\b/.test(lower)) return true;
  if (/\b(last|past|this) week\b/.test(lower)) return true;
  if (/\btoday\b/.test(lower)) return true;
  if (/\brecent(ly)?\b/.test(lower)) return true;
  if (hasMeaningfulWorkbenchQuery(question)) return true;
  return false;
}

/**
 * Map natural-language navigation to an in-app destination.
 * Search/workbench query is a separate tool — only used when filtering is intended.
 */
export function isEnterpriseLookupResearchIntent(question: string): boolean {
  const lower = question.toLowerCase();
  if (/\b(look\s*up|lookup)\s+online\b/.test(lower)) return false;
  if (/\b(google|internet|on the web)\b/.test(lower) && /\b(look\s*up|lookup)\b/.test(lower)) {
    return false;
  }
  if (/\bin\s+(lookup|research)\b/.test(lower)) return true;
  if (/\bpersonal\s+research\b/.test(lower)) return true;
  if (/\b(look\s*up|lookup)\b/.test(lower)) return true;
  if (
    /\bresearch\b/.test(lower) &&
    Boolean(extractRawIocCandidate(question)) &&
    !/\b(open|show|view)\s+(the\s+)?(indicator|inventory)\b/.test(lower)
  ) {
    return true;
  }
  return false;
}

/** Look up an IOC in enterprise personal research (`/research?value=`), not inventory. */
export function resolveEnterpriseLookupIocNavigation(
  question: string
): AppNavTarget | null {
  if (!isEnterpriseLookupResearchIntent(question)) return null;
  const value = extractRawIocCandidate(question);
  if (!value) return null;
  return {
    href: enterpriseLookupHref(value),
    label: `Look up ${value}`,
  };
}

export function resolveAppNavigation(question: string): AppNavTarget | null {
  const researchIoc = resolveEnterpriseLookupIocNavigation(question);
  if (researchIoc) return researchIoc;

  if (!hasNavigationIntent(question)) return null;

  const lower = question.toLowerCase();

  if (
    (/\b(patterns?|weekly patterns?)\b/.test(lower) ||
      (/\bthis week\b/.test(lower) &&
        !/\bindicators?\b/.test(lower) &&
        !/\bcases?\b/.test(lower))) &&
    !/\b(trends?|live)\b/.test(lower)
  ) {
    return { href: "/dashboards?view=patterns", label: "Go to patterns this week" };
  }

  if (
    /\b(trends?|30[\s-]?day|90[\s-]?day|projection|month over month|mom)\b/.test(lower) &&
    !/\bindicators?\b/.test(lower)
  ) {
    return { href: "/dashboards?view=trends", label: "Go to trends" };
  }

  if (/\b(live activity|live view|what'?s happening now|happening right now)\b/.test(lower)) {
    return { href: "/dashboards?view=live", label: "Go to live activity" };
  }

  if (/\b(dashboards?)\b/.test(lower)) {
    return { href: "/dashboards", label: "Go to dashboards" };
  }

  if (/\bhome\b/.test(lower) && /\b(go|take|show|open)\b/i.test(question)) {
    return { href: "/dashboards", label: "Go to dashboards" };
  }

  if (/\bclusters?\b/.test(lower)) {
    return { href: "/intelligence/clusters", label: "Go to clusters" };
  }

  if (/\b(threat actors?|threat groups?)\b/.test(lower)) {
    return { href: "/intelligence/threat-groups", label: "Go to threat actors" };
  }

  if (
    /\b(intelligence requirements?|intel requirements?)\b/.test(lower) ||
    (/\brequirements?\b/.test(lower) && /\bintelligence\b/.test(lower))
  ) {
    return { href: "/intelligence/requirements", label: "Go to intelligence requirements" };
  }

  if (
    /\bsources?\b/.test(lower) &&
    (/\bintelligence\b/.test(lower) || /\bintel\b/.test(lower) || /\b(source catalog|intel sources?)\b/.test(lower))
  ) {
    return { href: "/intelligence/sources", label: "Go to sources" };
  }

  if (/\bintelligence\b/.test(lower) && !/\bindicators?\b/.test(lower)) {
    return { href: "/intelligence/threat-groups", label: "Go to intelligence" };
  }

  if (
    /\blookup\b/.test(lower) &&
    !/\b(lookup account|lookup product|analyst ide)\b/.test(lower)
  ) {
    return { href: ENTERPRISE_LOOKUP_PATH, label: "Go to Lookup" };
  }

  if (/\bresearch\b/.test(lower) && /\b(open|go|show|take me)\b/i.test(question)) {
    return { href: ENTERPRISE_LOOKUP_PATH, label: "Go to Lookup" };
  }

  if (/\bworkbench\b/.test(lower)) {
    const tab = detectWorkbenchTab(question);
    return { href: tab, label: `Go to ${workbenchTabLabel(tab)}` };
  }

  const workbenchTab = detectWorkbenchTabFromMention(question);
  if (workbenchTab && !shouldUseWorkbenchSearch(question)) {
    return { href: workbenchTab, label: `Go to ${workbenchTabLabel(workbenchTab)}` };
  }

  return null;
}
