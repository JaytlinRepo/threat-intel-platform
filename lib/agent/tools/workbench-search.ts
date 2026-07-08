import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";
import { parseNavigationIntent } from "../navigation";
import { interpret, renderQuery } from "@/lib/search-query";
import { detectWorkbenchTab } from "../app-routes";

function isWorkbenchSearchRequest(question: string): boolean {
  const interpretation = interpret(question);
  const rendered = renderQuery(interpretation.query);
  if (!rendered) return false;
  return /\b(show|list|find|search|filter|indicators?|cases?|high|severity|last \d+)\b/i.test(
    question
  );
}

export function planWorkbenchSearchTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  if (input.context.surface === "analyst_ide") return null;
  if (!isWorkbenchSearchRequest(input.question)) return null;

  const nav = parseNavigationIntent(
    input.question,
    input.context,
    input.indicators,
    input.threadFocus ?? {}
  );
  const searchAction = nav.find((action) => action.kind === "run_search");
  if (!searchAction) {
    const interpretation = interpret(input.question);
    const rendered = renderQuery(interpretation.query);
    if (!rendered) return null;
    const tab = detectWorkbenchTab(input.question);
    const tabLabel = tab.split("/").pop() ?? "indicators";
    const actionId = `act_search_${Math.random().toString(36).slice(2, 10)}`;
    return {
      toolStep: {
        id: "tool_workbench_search",
        label: "Workbench search",
        detail: rendered,
      },
      actions: [
        {
          id: actionId,
          kind: "run_search",
          label: `Run workbench search on ${tabLabel}`,
          detail: rendered,
          payload: { query: rendered, tab },
        },
      ],
    };
  }

  return {
    toolStep: {
      id: "tool_workbench_search",
      label: "Workbench search",
      detail: searchAction.detail ?? searchAction.payload.query,
    },
    actions: [searchAction],
  };
}
