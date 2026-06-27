import type { AgentChatMode, AgentPageContext, AgentThinkingStep } from "./types";
import {
  hasNavigationIntent,
  parseNavigationIntent,
  resolveIndicatorFromText,
} from "./navigation";
import type { Indicator } from "@/lib/types";

function step(id: string, label: string, detail?: string): AgentThinkingStep {
  return detail ? { id, label, detail } : { id, label };
}

export function buildThinkingSteps(input: {
  question: string;
  mode: AgentChatMode;
  context: AgentPageContext;
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>;
}): AgentThinkingStep[] {
  const { question, mode, context, indicators } = input;
  const steps: AgentThinkingStep[] = [step("read", "Reading your question")];

  const indicator = resolveIndicatorFromText(question, indicators);
  if (indicator) {
    steps.push(
      step("match", `Matching ${indicator.value}`, `${indicator.type} · ${indicator.id}`)
    );
  } else if (hasNavigationIntent(question)) {
    steps.push(step("scan", "Scanning indicators"));
  }

  const navigation = parseNavigationIntent(question, context, indicators);
  if (navigation.length > 0) {
    steps.push(
      step(
        "plan",
        "Figuring out what to do",
        navigation.map((action) => action.label).join(" · ")
      )
    );
  } else if (mode === "ask") {
    steps.push(step("reason", "Thinking through your question"));
  } else {
    steps.push(step("plan", "Deciding what to do"));
  }

  steps.push(step("reply", "Putting together a reply"));
  return steps;
}

/** Milliseconds to show each thinking step before advancing. */
export const THINKING_STEP_MS = 320;
