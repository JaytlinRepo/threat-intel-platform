"use client";

import type { AgentThinkingState } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { Check, ChevronDown, Loader2 } from "lucide-react";

export function AgentThinking({ thinking }: { thinking: AgentThinkingState }) {
  const { steps, activeIndex } = thinking;
  const done = activeIndex >= steps.length;

  return (
    <div className="flex w-full min-w-0 justify-start">
      <div className="min-w-0 max-w-[95%] break-words [overflow-wrap:anywhere] rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2 animate-in fade-in-0 slide-in-from-bottom-1 duration-300">
        <details open className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[12px] text-[#D6D8D8]/70">
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-0 -rotate-90" />
            <span className={cn(!done && "animate-pulse")}>Thinking</span>
            {!done && <Loader2 className="h-3 w-3 animate-spin text-[#D6D8D8]/45" />}
          </summary>
          <ol className="mt-2 space-y-1.5 pl-1">
            {steps.map((step, index) => {
              const isDone = index < activeIndex || done;
              const isActive = !done && index === activeIndex;

              return (
                <li
                  key={step.id}
                  className={cn(
                    "flex items-start gap-2 text-[12px] leading-snug transition-all duration-300 ease-out",
                    index > activeIndex && !done && "opacity-30",
                    isDone && "text-[#D6D8D8]/55",
                    isActive && "text-[#D6D8D8]/85"
                  )}
                >
                  <span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    {isDone ? (
                      <Check className="h-3 w-3 text-emerald-400/80" aria-hidden />
                    ) : isActive ? (
                      <Loader2 className="h-3 w-3 animate-spin text-violet-300/80" aria-hidden />
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D6D8D8]/25" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 break-words [overflow-wrap:anywhere]">
                    <span className={cn(isActive && "font-medium")}>{step.label}</span>
                    {step.detail && (isDone || isActive) && (
                      <span className="mt-0.5 block text-[11px] text-[#D6D8D8]/45">
                        {step.detail}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </details>
      </div>
    </div>
  );
}
