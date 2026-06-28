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
    if (
      new RegExp(
        `^(show|see|view|open|go to|take me to|navigate to|display)\\s+(me\\s+)?(the\\s+)?${name}\\s*$`,
        "i"
      ).test(lower)
    ) {
      return true;
    }
    if (new RegExp(`^(the\\s+)?${name}\\s*$`, "i").test(lower)) {
      return true;
    }
  }
  return false;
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
  const interpretation = interpret(question);
  const rendered = renderQuery(interpretation.query);
  const hasMeaningfulQuery =
    !isEmptyStructuredQuery(interpretation.query) &&
    Boolean(rendered) &&
    !/^value:(?:(?:search|filter|query)\s+)?(?:indicators?|search|filter|query)$/i.test(
      rendered.trim()
    );

  if (/\b(search|filter|query|matching|where|with tag|tagged|containing|find all)\b/.test(lower)) {
    return hasMeaningfulQuery;
  }
  if (/\blast \d+ days?\b/.test(lower)) return true;
  if (/\b(last|past|this) week\b/.test(lower)) return true;
  if (/\btoday\b/.test(lower)) return true;
  if (/\brecent(ly)?\b/.test(lower)) return true;
  if (hasMeaningfulQuery) return true;
  if (/\b(all|every)\s+indicators?\b/i.test(question)) return true;
  return false;
}

/**
 * Map natural-language navigation to an in-app destination.
 * Search/workbench query is a separate tool — only used when filtering is intended.
 */
export function resolveAppNavigation(question: string): AppNavTarget | null {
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
