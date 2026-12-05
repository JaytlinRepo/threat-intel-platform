import type { IndicatorAgentBrief } from "./indicator-brief-types";

const SENTENCE_END = /[.!?…]["')\]]*$/u;
const PLATFORM_RECOMMENDS_RE =
  /\b(?:the\s+)?platform recommends\s+(allow|block|monitor|investigate)\b/gi;

/** Append a period when the line does not already end with sentence punctuation. */
export function ensureTerminalPeriod(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return trimmed;
  if (SENTENCE_END.test(trimmed)) return trimmed;
  return `${trimmed}.`;
}

/**
 * The Assessment slot is the agent's voice. The platform recommendation is
 * already final in tool context — the agent delivers it, it does not cite
 * "the platform recommends …" as if someone else wrote the conclusion.
 */
export function speakAssessmentAsAgent(text: string): string {
  const rewritten = text.replace(PLATFORM_RECOMMENDS_RE, "$1");
  return rewritten.replace(
    /(^|[.!?…]\s+|—\s+)([a-z])/g,
    (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`
  );
}

export function formatAgentBriefProse(brief: IndicatorAgentBrief): IndicatorAgentBrief {
  return {
    ...brief,
    headline: ensureTerminalPeriod(speakAssessmentAsAgent(brief.headline)),
    summary: ensureTerminalPeriod(speakAssessmentAsAgent(brief.summary)),
    bullets: brief.bullets.map((bullet) =>
      ensureTerminalPeriod(speakAssessmentAsAgent(bullet))
    ),
  };
}
