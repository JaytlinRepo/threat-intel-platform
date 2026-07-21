import type { AgentProposedAction } from "../types";
import type { AgentToolPlanInput } from "./types";
import { parseIreWorkflowIntent } from "../ire-workflow-intent";

function wantsIreMutation(question: string, surface: string): boolean {
  const lower = question.toLowerCase();
  const scoped = surface === "ire" || /\b(ire|individual research environment|scratchpad)\b/.test(lower);
  if (!scoped) return false;
  return (
    /\b(create|add|new|make|delete|remove|rename|update|edit|write|pin|save|open)\b/.test(
      lower
    ) &&
    /\b(note|folder|chart|attributes|ire|inbox|directory|file|item|indicator|ioc|this)\b/.test(
      lower
    )
  );
}

export function planIreWorkspaceTool(input: AgentToolPlanInput): {
  toolStep: { id: string; label: string; detail?: string };
  actions: AgentProposedAction[];
} | null {
  if (!wantsIreMutation(input.question, input.context.surface)) return null;

  const actions = parseIreWorkflowIntent(
    input.question,
    input.context,
    input.ireWorkspace
  );
  if (actions.length === 0) return null;

  const primary = actions[0]!;
  return {
    toolStep: {
      id: `tool_${primary.kind}`,
      label: primary.label,
      detail: primary.detail,
    },
    actions,
  };
}
