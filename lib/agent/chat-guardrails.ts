/**
 * Chat guardrails for the investigation agent — classify input before routing.
 */

import {
  ADMIN_REQUEST_REFUSAL,
  HARMFUL_REQUEST_REFUSAL,
  IMPLEMENTATION_REQUEST_REFUSAL,
  isHarmfulQuestion,
  isImplementationQuestion,
  isInternalInfrastructureQuestion,
} from "./out-of-scope";
import {
  autonomousBriefRedirect,
  autonomousVerdictRedirect,
  detectResearchAssistHint,
  formatAgentAbilitiesReply,
  isAbilityInquiry,
  isAutonomousBriefRequest,
  isAutonomousVerdictRequest,
} from "./ability-rubric";
import {
  formatLookupAbilitiesReply,
  isLookupEnvironmentQuestion,
  lookupEnvironmentRedirect,
} from "./lookup-agent-rubric";
import { detectSmallTalk, formatSmallTalkReply } from "./conversational";

export type AgentChatGuardrailResult =
  | { kind: "allow" }
  | { kind: "refusal"; content: string }
  | { kind: "ability_inquiry"; content: string }
  | { kind: "small_talk"; content: string };

export function evaluateAgentChatGuardrails(
  question: string,
  options?: { surface?: string }
): AgentChatGuardrailResult {
  const trimmed = question.trim();
  const isLookup =
    options?.surface === "analyst_ide" || options?.surface === "enterprise_lookup";
  if (!trimmed) {
    return { kind: "refusal", content: "Ask a question or tell me what you want to do in the platform." };
  }

  // Greetings / thanks / "how are you" — answer in kind before any routing so
  // an open session can't turn "hello" into an indicator summary.
  const smallTalk = detectSmallTalk(trimmed);
  if (smallTalk) {
    return {
      kind: "small_talk",
      content: formatSmallTalkReply(smallTalk, options?.surface ?? "platform"),
    };
  }

  if (isHarmfulQuestion(trimmed)) {
    return { kind: "refusal", content: HARMFUL_REQUEST_REFUSAL };
  }

  if (isImplementationQuestion(trimmed)) {
    return { kind: "refusal", content: IMPLEMENTATION_REQUEST_REFUSAL };
  }

  if (isInternalInfrastructureQuestion(trimmed)) {
    return { kind: "refusal", content: ADMIN_REQUEST_REFUSAL };
  }

  if (
    !isLookup &&
    isAutonomousVerdictRequest(trimmed)
  ) {
    return { kind: "refusal", content: autonomousVerdictRedirect() };
  }

  if (
    !isLookup &&
    isAutonomousBriefRequest(trimmed)
  ) {
    return { kind: "refusal", content: autonomousBriefRedirect() };
  }

  if (isLookup && isLookupEnvironmentQuestion(trimmed)) {
    return { kind: "refusal", content: lookupEnvironmentRedirect() };
  }

  if (isAbilityInquiry(trimmed)) {
    return {
      kind: "ability_inquiry",
      content: isLookup ? formatLookupAbilitiesReply() : formatAgentAbilitiesReply(),
    };
  }

  return { kind: "allow" };
}

export function formatResearchAssistHintReply(question: string): string | null {
  const trimmed = question.trim();
  if (!/\?$/.test(trimmed)) return null;

  const researchHint = detectResearchAssistHint(trimmed);
  if (!researchHint) return null;

  const example = researchHint.examplePrompt
    ? `\n\nTry: "${researchHint.examplePrompt}"`
    : "";
  return `${researchHint.suggestion}${example}`;
}
