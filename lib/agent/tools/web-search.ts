import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";

const CVE_RE = /\bCVE-\d{4}-\d+\b/i;

const WEB_SEARCH_TRIGGER =
  /\b(search (the )?(web|internet)|google (this|for)|look (this )?up online|web search|latest (news|advisory|intel)|find (an )?advisory|what('s| is) (the )?latest on|(recent|public|external|open[- ]source) (reporting|intel|advisor(y|ies)|coverage|write[- ]?ups?)|(any|recent) (reporting|news|advisor(y|ies)|coverage) (on|about|for)|known about|reported (on|about)|news (on|about)|open web|osint)\b/i;

export function isWebSearchRequest(question: string): boolean {
  return WEB_SEARCH_TRIGGER.test(question) || CVE_RE.test(question);
}

// Feed-browse phrasing — "what's new in my feeds", "latest from Talos", "pull
// recent articles". The web_search executor already blends the user's subscribed
// feeds (getFeedLibraryState → runWebSearch), so routing these here reads and
// summarizes the feeds. Kept tight so indicator questions aren't hijacked: either
// an explicit feed reference, or a browse verb PLUS a feed noun.
const FEED_LIBRARY_REF = /\b(my|the)\s+feeds?\b|\bfeed\s+library\b/i;
const FEED_BROWSE_VERB = /\b((what'?s|anything)\s+new|latest|recent(?:ly)?|pull|catch\s+me\s+up|round[-\s]?up|show\s+me|any\s+new)\b/i;
const FEED_NOUN = /\b(feed|feeds|blog|blogs|article|articles|post|posts|headlines?)\b/i;

export function isFeedBrowseRequest(question: string): boolean {
  if (FEED_LIBRARY_REF.test(question)) return true;
  return FEED_BROWSE_VERB.test(question) && FEED_NOUN.test(question);
}

export function buildWebSearchQuery(question: string): string {
  const cve = question.match(CVE_RE)?.[0]?.toUpperCase();
  if (cve) return `${cve} vulnerability advisory`;

  return question
    .replace(/\b(search (the )?(web|internet)|google|look up online|web search for)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function planWebSearchTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  const feedBrowse = isFeedBrowseRequest(input.question);
  if (!isWebSearchRequest(input.question) && !feedBrowse) return null;

  const query = buildWebSearchQuery(input.question);
  if (!query) return null;

  const actionId = `act_ws_${Math.random().toString(36).slice(2, 10)}`;

  return {
    toolStep: {
      id: "tool_web_search",
      label: feedBrowse ? "Your feeds + web" : "Web search",
      detail: query,
    },
    actions: [
      {
        id: actionId,
        kind: "web_search",
        label: feedBrowse
          ? `Pull "${query}" from your feeds and the web`
          : `Search the web for "${query}"`,
        detail: "Returns cited snippets — not an autonomous assessment",
        payload: { query },
      },
    ],
  };
}
