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
  tone = "default",
  /** When true, skip the Thinking ▾ chrome — parent already provides Assessment framing. */
  inline = false,
}: {
  targetText: string;
  active: boolean;
  durationMs: number;
  defaultExpanded?: boolean;
  /** Operational tone for lookup — no pulse, no typewriter, collapsed by default. */
  tone?: "default" | "operational";
  inline?: boolean;
}) {
  const streamTypewriter = tone === "default";
  const { displayed, isStreaming, caughtUp } = useTypewriterStream(
    targetText,
    active && streamTypewriter
  );
  const [expanded, setExpanded] = useState(defaultExpanded ?? false);

  useEffect(() => {
    if (defaultExpanded !== undefined) setExpanded(defaultExpanded);
  }, [defaultExpanded]);

  const label = resolveThinkingLabel({ active, durationMs, tone });
  const bodyText = streamTypewriter ? displayed : targetText;

  const body = (
    <p
      className={cn(
        "text-[13px] leading-[1.65] text-foreground/65",
        tone === "default" && "italic"
      )}
    >
      {bodyText}
      {streamTypewriter && isStreaming && (
        <span
          className="ml-0.5 inline-block h-[0.85em] w-[2px] animate-pulse bg-primary/35 align-[-2px]"
          aria-hidden
        />
      )}
      {streamTypewriter && isStreaming && caughtUp && (
        <span className="sr-only">Still working</span>
      )}
    </p>
  );

  if (inline) {
    return <div aria-live="polite">{body}</div>;
  }

  return (
    <div className="mb-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="group flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[12px] text-foreground/60 transition-colors hover:text-foreground/75"
        aria-expanded={expanded}
      >
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
            expanded ? "rotate-0" : "-rotate-90"
          )}
        />
        <span>{label}</span>
      </button>

      {expanded && <div className="mt-1 px-1 pb-1">{body}</div>}
    </div>
  );
}

function resolveThinkingLabel(input: {
  active: boolean;
  durationMs: number;
  tone: "default" | "operational";
}): string {
  if (input.active) {
    return input.tone === "operational"
      ? "Processing vendor findings…"
      : "Thinking…";
  }
  if (input.durationMs > 0) {
    const seconds = Math.max(1, Math.round(input.durationMs / 1000));
    return input.tone === "operational"
      ? seconds === 1
        ? "Processed in 1s"
        : `Processed in ${seconds}s`
      : formatThoughtDuration(input.durationMs);
  }
  return input.tone === "operational" ? "Processing" : "Thinking";
}
