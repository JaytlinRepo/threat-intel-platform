"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentThinkingState, AgentThinkingStep } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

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
      return "Working out which tools will actually answer this…";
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

/** Type a line out character-by-character; restarts when the text changes. */
function useTypedLine(text: string): { typed: string; done: boolean } {
  const [count, setCount] = useState(0);
  const ref = useRef(text);
  ref.current = text;
  useEffect(() => {
    setCount(0);
    const interval = window.setInterval(() => {
      setCount((c) => (c >= ref.current.length ? c : c + 1));
    }, 26);
    return () => window.clearInterval(interval);
  }, [text]);
  return { typed: text.slice(0, count), done: count >= text.length };
}

/**
 * "Thinking out loud" narration log — the agent talks itself through the
 * process in light gray, one thought per stage, the newest one typing out.
 * The window is capped to a few lines and auto-scrolls to the latest thought
 * as tools run, so it never stretches down the chat.
 */
export function AgentThinking({ thinking }: { thinking: AgentThinkingState }) {
  const { steps, activeIndex } = thinking;

  // Every stage reached so far becomes a narration line; the last one types.
  const reached = steps.slice(0, Math.min(activeIndex + 1, steps.length));
  const lines = reached.map((step) => ({ id: step.id, text: narrate(step) }));
  const lastIndex = lines.length - 1;
  const { typed, done } = useTypedLine(lines[lastIndex]?.text ?? "");

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length, typed]);

  return (
    <div className="flex w-full min-w-0 justify-start">
      <div className="flex min-w-0 max-w-[92%] items-start gap-2">
        <span
          className="mt-[7px] h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#D6D8D8]/35"
          aria-hidden
        />
        <div
          ref={scrollRef}
          className={cn(
            "max-h-[7.25rem] min-w-0 overflow-hidden text-[12px] italic leading-relaxed text-[#D6D8D8]/45",
            lines.length > 4 && "[mask-image:linear-gradient(to_bottom,transparent,#000_20px)]"
          )}
        >
          {lines.map((line, index) => {
            const isLast = index === lastIndex;
            return (
              <p
                key={`${line.id}-${index}`}
                className={cn(
                  "break-words [overflow-wrap:anywhere]",
                  isLast ? "text-[#D6D8D8]/55" : "text-[#D6D8D8]/35"
                )}
              >
                {isLast ? typed : line.text}
                {isLast && !done && (
                  <span className="ml-0.5 inline-block h-[0.85em] w-[2px] translate-y-[1px] animate-pulse bg-[#D6D8D8]/40 align-baseline" />
                )}
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
}
