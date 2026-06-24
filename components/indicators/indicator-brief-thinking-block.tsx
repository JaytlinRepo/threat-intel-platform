"use client";

import { useEffect, useState } from "react";
import { useTypewriterStream } from "@/components/indicators/use-typewriter-stream";
import { formatThoughtDuration } from "@/lib/indicator-brief-thinking-trace";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

export function IndicatorBriefThinkingBlock({
  targetText,
  active,
  durationMs,
  defaultExpanded,
}: {
  targetText: string;
  active: boolean;
  durationMs: number;
  defaultExpanded?: boolean;
}) {
  const { displayed, isStreaming, caughtUp } = useTypewriterStream(targetText, active);
  const [expanded, setExpanded] = useState(defaultExpanded ?? true);

  useEffect(() => {
    if (defaultExpanded !== undefined) setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  useEffect(() => {
    if (!active && durationMs > 0) {
      const t = window.setTimeout(() => setExpanded(false), 400);
      return () => window.clearTimeout(t);
    }
  }, [active, durationMs]);

  const label = active
    ? "Thinking…"
    : durationMs > 0
      ? formatThoughtDuration(durationMs)
      : "Thinking";

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="group flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[12px] text-[#D6D8D8]/45 hover:text-[#D6D8D8]/60 transition-colors"
        aria-expanded={expanded}
      >
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
            expanded ? "rotate-0" : "-rotate-90"
          )}
        />
        <span className={cn(active && "animate-pulse")}>{label}</span>
      </button>

      {expanded && (
        <div className="mt-1 px-1 pb-1">
          <p className="text-[13px] leading-[1.65] italic text-[#D6D8D8]/50">
            {displayed}
            {isStreaming && (
              <span
                className="inline-block w-[2px] h-[0.85em] ml-0.5 align-[-2px] bg-[#D6D8D8]/35 animate-pulse"
                aria-hidden
              />
            )}
            {isStreaming && caughtUp && (
              <span className="sr-only">Still working</span>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
