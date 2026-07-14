import type { AgentPageContext, AgentThinkingStep } from "./types";
import { detectSmallTalk } from "./conversational";
import { evaluateAgentChatGuardrails } from "./chat-guardrails";
import { planAgentTools } from "./orchestrate";
import type { AgentLookupResearchContext } from "./lookup-research-context";
import {
  isLookupArticleResearchQuestion,
  isLookupAutoWebSearchQuestion,
  isLookupPublicWebQuestion,
} from "./lookup-indicator-analysis";
import { isLookupArticleFollowUpQuestion } from "./lookup-session-scope";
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
  context: AgentPageContext;
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>;
  lookupResearch?: AgentLookupResearchContext | null;
}): AgentThinkingStep[] {
  const { question, context, indicators, lookupResearch } = input;
  if (
    detectSmallTalk(question) ||
    evaluateAgentChatGuardrails(question, { surface: context.surface }).kind !== "allow"
  ) {
    return [step("reply", "Drafting a clear reply")];
  }

  const steps: AgentThinkingStep[] = [step("read", "Reading your question")];

  if (
    (context.surface === "analyst_ide" || context.surface === "enterprise_lookup") &&
    lookupResearch?.activeSession
  ) {
    steps.push(
      step(
        "session",
        "Reviewing your lookup session",
        lookupResearch.activeSession.normalizedValue
      )
    );
    if (lookupResearch.activeSession.assessment) {
      steps.push(step("assessment", "Reading vendor assessment"));
    }
    if (isLookupPublicWebQuestion(question)) {
      steps.push(step("web", "Searching public sources and forums"));
    } else if (
      isLookupArticleResearchQuestion(question) ||
      isLookupArticleFollowUpQuestion(question)
    ) {
      steps.push(step("articles", "Searching articles and advisories"));
      steps.push(step("summarize", "Summarizing public reporting"));
    } else if (isLookupAutoWebSearchQuestion(question)) {
      steps.push(step("web", "Searching external advisories"));
    }
  }

  const indicator = resolveIndicatorFromText(question, indicators);
  if (indicator) {
    steps.push(
      step("match", `Matching ${indicator.value}`, `${indicator.type} · ${indicator.id}`)
    );
  } else if (hasNavigationIntent(question)) {
    steps.push(step("scan", "Scanning indicators"));
  }

  const navigation = parseNavigationIntent(question, context, indicators);
  const orchestration = planAgentTools({
    question,
    context,
    indicators,
    lookupResearch,
  });
  if (orchestration.toolSteps.length > 0) {
    steps.push(step("tools", "Selecting tools"));
  } else if (navigation.length > 0) {
    steps.push(
      step(
        "plan",
        "Figuring out what to do",
        navigation.map((action) => action.label).join(" · ")
      )
    );
  } else {
    steps.push(step("reason", "Connecting context to your question"));
  }

  steps.push(step("reply", "Drafting a clear reply"));
  return steps;
}

/** Milliseconds to show each thinking step before advancing. */
export const THINKING_STEP_MS = 260;

/** Pause after the final thinking step before the reply appears. */
export const THINKING_REPLY_PAUSE_MS = 220;

/** Minimum total thinking time so fast paths still feel deliberate. */
export const THINKING_MIN_MS = 480;

export function thinkingDurationMs(stepCount: number): number {
  if (stepCount <= 0) return THINKING_MIN_MS;
  const stepped = stepCount * THINKING_STEP_MS + THINKING_REPLY_PAUSE_MS;
  return Math.max(THINKING_MIN_MS, stepped);
}
