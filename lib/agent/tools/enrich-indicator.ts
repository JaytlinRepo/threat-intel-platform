import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";
import { parseWorkflowIntent } from "../workflow-intent";

function wantsEnrich(question: string): boolean {
  return /\b(enrich|enrichment|re-enrich|refresh enrichment|run enrichment|vendor data|refresh vendors?)\b/i.test(
    question
  );
}

export function planEnrichIndicatorTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  if (input.context.surface === "analyst_ide") return null;
  if (!wantsEnrich(input.question)) return null;

  const workflow = parseWorkflowIntent(
    input.question,
    input.context,
    input.indicators,
    input.threadFocus ?? {}
  );
  const enrich = workflow.find((action) => action.kind === "enrich_indicator");
  if (!enrich) return null;

  return {
    toolStep: {
      id: "tool_enrich_indicator",
      label: "Vendor enrichment",
      detail: enrich.detail ?? enrich.payload.indicatorId,
    },
    actions: [enrich],
  };
}
