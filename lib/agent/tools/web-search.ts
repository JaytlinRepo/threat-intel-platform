import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";

const CVE_RE = /\bCVE-\d{4}-\d+\b/i;

const WEB_SEARCH_TRIGGER =
  /\b(search (the )?(web|internet)|google (this|for)|look (this )?up online|web search|latest (news|advisory|intel)|find (an )?advisory|what('s| is) (the )?latest on|(recent|public|external|open[- ]source) (reporting|intel|advisor(y|ies)|coverage|write[- ]?ups?)|(any|recent) (reporting|news|advisor(y|ies)|coverage) (on|about|for)|known about|reported (on|about)|news (on|about)|open web|osint)\b/i;

export function isWebSearchRequest(question: string): boolean {
  return WEB_SEARCH_TRIGGER.test(question) || CVE_RE.test(question);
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
  if (!isWebSearchRequest(input.question)) return null;

  const query = buildWebSearchQuery(input.question);
  if (!query) return null;

  const actionId = `act_ws_${Math.random().toString(36).slice(2, 10)}`;

  return {
    toolStep: {
      id: "tool_web_search",
      label: "Web search",
      detail: query,
    },
    actions: [
      {
        id: actionId,
        kind: "web_search",
        label: `Search the web for "${query}"`,
        detail: "Returns cited snippets — not an autonomous assessment",
        payload: { query },
      },
    ],
  };
}
