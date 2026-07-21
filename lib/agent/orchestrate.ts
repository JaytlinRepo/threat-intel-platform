/**
 * Agent tool orchestration — select tools for a question + surface context.
 */

import { parseNavigationIntent } from "./navigation";
import { parseWorkflowIntent } from "./workflow-intent";
import { resolveProductivityNavigation } from "./productivity-routes";
import { parseLookupWorkflowIntent } from "./lookup-workflow-intent";
import { parseIreWorkflowIntent } from "./ire-workflow-intent";
import type { AgentProposedAction, AgentToolStep } from "./types";
import { planWebSearchTool } from "./tools/web-search";
import { planWorkbenchSearchTool } from "./tools/workbench-search";
import { planEnrichIndicatorTool } from "./tools/enrich-indicator";
import { planLookupRefreshTool } from "./tools/lookup-refresh";
import { planBrowserNavigateTool } from "./tools/browser-navigate";
import { planIreWorkspaceTool } from "./tools/ire-workspace";
import type { AgentOrchestrationPlan, AgentToolDefinition, AgentToolPlanInput } from "./tools/types";

function newNavId(): string {
  return `act_nav_${Math.random().toString(36).slice(2, 10)}`;
}

const PLATFORM_TOOL_CATALOG: AgentToolDefinition[] = [
  {
    id: "ire_workspace",
    label: "IRE workspace",
    surfaces: ["platform"],
    whenToUse:
      "Create, edit, rename, delete, or open notes/folders/charts in the Individual Research Environment",
    matches: (input) => planIreWorkspaceTool(input) !== null,
    plan: (input) => planIreWorkspaceTool(input),
  },
  {
    id: "web_search",
    label: "Web search",
    surfaces: ["both"],
    whenToUse: "External advisory, CVE, or news context not present in tenant or vendor enrichment",
    matches: (input) => planWebSearchTool(input) !== null,
    plan: (input) => planWebSearchTool(input),
  },
  {
    id: "workbench_search",
    label: "Workbench search",
    surfaces: ["platform"],
    whenToUse: "Filter indicators, cases, or campaigns already in the enterprise workbench",
    matches: (input) => planWorkbenchSearchTool(input) !== null,
    plan: (input) => planWorkbenchSearchTool(input),
  },
  {
    id: "enrich_indicator",
    label: "Vendor enrichment",
    surfaces: ["platform"],
    whenToUse: "Refresh GreyNoise, VirusTotal, or other configured vendor claims on an indicator",
    matches: (input) => planEnrichIndicatorTool(input) !== null,
    plan: (input) => planEnrichIndicatorTool(input),
  },
  {
    id: "lookup_refresh",
    label: "Lookup refresh",
    surfaces: ["lookup"],
    whenToUse: "Re-query vendor sources for the open lookup session",
    matches: (input) => planLookupRefreshTool(input) !== null,
    plan: (input) => planLookupRefreshTool(input),
  },
  {
    id: "browser_navigate",
    label: "Research browser",
    surfaces: ["platform"],
    whenToUse: "Navigate the Intellescope Desktop research browser (desktop shell only)",
    matches: (input) => planBrowserNavigateTool(input) !== null,
    plan: (input) => planBrowserNavigateTool(input),
  },
];

function surfaceAllowed(tool: AgentToolDefinition, surface: string): boolean {
  if (tool.surfaces.includes("both")) return true;
  if (surface === "analyst_ide" || surface === "enterprise_lookup") {
    return tool.surfaces.includes("lookup");
  }
  return tool.surfaces.includes("platform");
}

function planFromExistingParsers(input: AgentToolPlanInput): AgentProposedAction[] {
  if (
    input.context.surface === "analyst_ide" ||
    input.context.surface === "enterprise_lookup"
  ) {
    const actions = parseLookupWorkflowIntent(input.question, input.lookupResearch);
    if (input.context.surface === "enterprise_lookup") {
      return actions.filter((action) => action.kind !== "lookup_compare");
    }
    return actions;
  }

  const ireActions = parseIreWorkflowIntent(
    input.question,
    input.context,
    input.ireWorkspace
  );
  if (ireActions.length > 0) return ireActions;

  const productivity = resolveProductivityNavigation(input.question);
  if (productivity && productivity !== "admin-blocked") {
    return [
      {
        id: newNavId(),
        kind: "navigate",
        label: productivity.label,
        payload: { href: productivity.href },
      },
    ];
  }

  const threadFocus = input.threadFocus ?? {};

  // Workflow mutations (report / enrich / case / submit) beat tab-open navigation
  // so "generate report" is not reduced to "open Reports tab". Lookup returns earlier.
  const workflow = parseWorkflowIntent(
    input.question,
    input.context,
    input.indicators,
    threadFocus
  );
  const workflowPriority = workflow.filter((action) =>
    ["generate_report", "enrich_indicator", "create_case", "submit_indicator"].includes(
      action.kind
    )
  );
  if (workflowPriority.length > 0) return workflowPriority;

  const navigation = parseNavigationIntent(
    input.question,
    input.context,
    input.indicators,
    threadFocus
  );
  if (navigation.length > 0) return navigation;

  if (workflow.length > 0) return workflow;

  return [];
}

function actionToToolStep(action: AgentProposedAction): AgentToolStep {
  const detail = action.detail ?? action.payload.query ?? action.payload.value;
  return {
    id: `tool_${action.kind}_${action.id}`,
    label: action.label,
    detail,
  };
}

function toolIdForAction(action: AgentProposedAction): AgentToolDefinition["id"] {
  if (action.kind.startsWith("ire_")) return "ire_workspace";
  if (action.kind === "web_search") return "web_search";
  if (action.kind === "run_search") return "workbench_search";
  if (action.kind === "enrich_indicator") return "enrich_indicator";
  if (action.kind === "lookup_refresh") return "lookup_refresh";
  if (action.kind === "lookup_open_session") return "lookup_open_session";
  if (action.kind === "lookup_compare") return "lookup_compare";
  if (action.kind === "navigate" || action.kind === "open_entity") return "navigate";
  if (action.kind === "generate_report") return "generate_report";
  if (action.kind === "create_case") return "create_case";
  if (action.kind === "submit_indicator") return "submit_indicator";
  return "platform_help";
}

export function planAgentTools(input: AgentToolPlanInput): AgentOrchestrationPlan {
  const toolSteps: AgentToolStep[] = [];
  const actions: AgentProposedAction[] = [];

  for (const tool of PLATFORM_TOOL_CATALOG) {
    if (!surfaceAllowed(tool, input.context.surface)) continue;
    if (!tool.matches(input)) continue;
    const planned = tool.plan(input);
    if (!planned) continue;
    toolSteps.push(planned.toolStep);
    actions.push(...planned.actions);
    break;
  }

  if (actions.length === 0) {
    const parsed = planFromExistingParsers(input);
    for (const action of parsed) {
      actions.push(action);
      toolSteps.push(actionToToolStep(action));
    }
  } else {
    const parsed = planFromExistingParsers(input).filter(
      (action) => action.kind !== "web_search"
    );
    for (const action of parsed) {
      if (actions.some((existing) => existing.kind === action.kind)) continue;
      actions.push(action);
      toolSteps.push(actionToToolStep(action));
    }
  }

  return {
    toolSteps,
    actions,
    primaryToolId: actions[0] ? toolIdForAction(actions[0]) : undefined,
  };
}

export function listAgentToolsForSurface(surface: string): Array<Pick<AgentToolDefinition, "id" | "label" | "whenToUse">> {
  return PLATFORM_TOOL_CATALOG.filter((tool) => surfaceAllowed(tool, surface)).map((tool) => ({
    id: tool.id,
    label: tool.label,
    whenToUse: tool.whenToUse,
  }));
}
