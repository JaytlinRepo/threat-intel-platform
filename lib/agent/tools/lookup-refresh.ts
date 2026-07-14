import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";
import { parseLookupWorkflowIntent } from "../lookup-workflow-intent";

function wantsLookupRefresh(question: string): boolean {
  return /\b(refresh|re-?query|update)\b.*\b(enrich|enrichment|sources?|vendors?)\b/i.test(
    question
  );
}

export function planLookupRefreshTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  if (input.context.surface !== "analyst_ide" && input.context.surface !== "enterprise_lookup") {
    return null;
  }
  if (!input.lookupResearch?.activeSession) return null;
  if (!wantsLookupRefresh(input.question)) return null;

  const actions = parseLookupWorkflowIntent(input.question, input.lookupResearch);
  const refresh = actions.find((action) => action.kind === "lookup_refresh");
  if (!refresh) return null;

  return {
    toolStep: {
      id: "tool_lookup_refresh",
      label: "Lookup refresh",
      detail: refresh.detail ?? input.lookupResearch.activeSession.normalizedValue,
    },
    actions: [refresh],
  };
}
