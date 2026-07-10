"use client";

import type { AgentThinkingState, AgentThinkingStep } from "@/lib/agent/types";
import { ThinkingNarration } from "@/components/ui/thinking-narration";

/** Trim a long tool detail (e.g. a web query) so the line stays condensed. */
function short(detail?: string, max = 52): string | undefined {
  if (!detail) return undefined;
  const clean = detail.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** First-person "thinking out loud" line for a process stage. */
function narrate(step: AgentThinkingStep): string {
  switch (step.id) {
    case "read":
      return "Let me read what you're asking…";
    case "session":
      return step.detail
        ? `Looking at the lookup you have open — ${step.detail}…`
        : "Looking at the lookup you have open…";
    case "assessment":
      return "Checking what the vendors already reported…";
    case "match":
      return "Pulling up that indicator's record…";
    case "scan":
      return "Scanning your indicators…";
    case "tools":
      return "Running the lookups I need…";
    case "plan":
      return "Figuring out what to do…";
    case "web": {
      const q = short(step.detail);
      return q ? `Searching public sources — ${q}…` : "Let me search public sources for this…";
    }
    case "articles":
      return "Looking for recent articles and advisories…";
    case "summarize":
      return "Reading through what the reporting says…";
    case "reason":
      return "Connecting the context to your question…";
    case "reply":
      return "Alright — let me write this up clearly…";
    default:
      return `${step.label}…`;
  }
}

/**
 * The agent's process narrated to itself while it works — maps the reached
 * thinking stages to first-person lines and renders the shared narration log.
 */
export function AgentThinking({ thinking }: { thinking: AgentThinkingState }) {
  const { steps, activeIndex } = thinking;
  const reached = steps.slice(0, Math.min(activeIndex + 1, steps.length));
  const lines = reached.map((step) => narrate(step));
  return <ThinkingNarration lines={lines} className="max-w-[92%]" />;
}
