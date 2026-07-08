/**
 * Tenant case search — filter open cases by keywords in the question.
 */

import type { AgentResearchRunContext } from "./context";
import type { AgentResearchToolResult } from "./types";

function wantsCaseSearch(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\b(cases?|investigation|incident)\b/.test(lower) &&
    /\b(show|list|find|open|my|assigned|high|critical|phishing|ransomware)\b/.test(lower)
  );
}

export function runTenantCaseSearchTool(
  ctx: AgentResearchRunContext
): AgentResearchToolResult | null {
  if (!ctx.tenant) return null;
  if (!wantsCaseSearch(ctx.question)) return null;

  const lower = ctx.question.toLowerCase();
  let matches = ctx.tenant.cases;

  if (/\bopen\b/.test(lower)) {
    matches = matches.filter((case_) => case_.status === "open");
  }
  if (/\b(high|critical|elevated)\b/.test(lower)) {
    matches = matches.filter((case_) => case_.severity === "elevated" || case_.severity === "critical");
  }
  if (/\bphishing\b/.test(lower)) {
    matches = matches.filter((case_) => /phish/i.test(case_.title));
  }
  if (/\bransomware\b/.test(lower)) {
    matches = matches.filter((case_) => /ransom/i.test(case_.title));
  }

  const preview = matches.slice(0, 5);
  if (preview.length === 0) {
    return {
      toolId: "tenant_case_search",
      label: "Tenant case search",
      detail: "no matches",
      claims: [
        {
          id: "case_search_empty",
          source: "tenant_cases",
          fact: "No cases in your tenant match that filter — try opening **Workbench → Cases** or start a new investigation.",
        },
      ],
    };
  }

  return {
    toolId: "tenant_case_search",
    label: "Tenant case search",
    detail: `${preview.length} match${preview.length === 1 ? "" : "es"}`,
    claims: preview.map((case_, index) => ({
      id: `case_${case_.id}_${index}`,
      source: "tenant_cases",
      fact: `**${case_.title}** — ${case_.status}, ${case_.severity} severity${case_.indicatorIds.length > 0 ? `, ${case_.indicatorIds.length} linked IOC${case_.indicatorIds.length === 1 ? "" : "s"}` : ""}.`,
    })),
  };
}
