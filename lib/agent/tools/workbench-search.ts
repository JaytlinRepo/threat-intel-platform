import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";
import { parseNavigationIntent } from "../navigation";
import { parseWorkflowIntent } from "../workflow-intent";
import { resolveProductivityNavigation } from "../productivity-routes";
import { matchPlatformHelp } from "../platform-help";
import { isIndicatorScopedQuestion } from "../session-memory";
import { detectWorkbenchTab, shouldUseWorkbenchSearch } from "../app-routes";
import { interpret, renderQuery } from "@/lib/search-query";

function hasExplicitWorkbenchSearchIntent(question: string): boolean {
  if (isIndicatorScopedQuestion(question)) {
    return /\b(search|filter|find all|matching|where|tagged|containing)\b/i.test(question);
  }
  return shouldUseWorkbenchSearch(question);
}

export function planWorkbenchSearchTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  if (input.context.surface === "analyst_ide") return null;
  if (matchPlatformHelp(input.question)) return null;

  const threadFocus = input.threadFocus ?? {};

  const productivity = resolveProductivityNavigation(input.question);
  if (productivity && productivity !== "admin-blocked") return null;

  const workflow = parseWorkflowIntent(
    input.question,
    input.context,
    input.indicators,
    threadFocus
  );
  if (workflow.length > 0) return null;

  const nav = parseNavigationIntent(
    input.question,
    input.context,
    input.indicators,
    threadFocus
  );

  const searchAction = nav.find((action) => action.kind === "run_search");
  if (searchAction) {
    return {
      toolStep: {
        id: "tool_workbench_search",
        label: "Workbench search",
        detail: searchAction.detail ?? searchAction.payload.query,
      },
      actions: [searchAction],
    };
  }

  if (nav.some((action) => action.kind === "navigate" || action.kind === "open_entity")) {
    return null;
  }

  if (!hasExplicitWorkbenchSearchIntent(input.question)) return null;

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
