"use client";

import { useAgent } from "@/components/agent/agent-provider";
import type { AgentContextSuggestion } from "@/lib/agent/context-suggestions";
import { lookupSuggestionSectionLabel } from "@/lib/agent/lookup-suggestions";
import { cn } from "@/lib/utils";

export function AgentSuggestionChips({
  suggestions,
  variant = "compact",
  className,
}: {
  suggestions: AgentContextSuggestion[];
  variant?: "empty" | "compact";
  className?: string;
}) {
  const { sendMessage, busy, context } = useAgent();
  const isLookup = context.surface === "analyst_ide";

  if (suggestions.length === 0) return null;

  const isEmpty = variant === "empty";
  const sectionLabel = isLookup ? lookupSuggestionSectionLabel() : "Related to this view";

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {!isEmpty && (
        <p className="text-[10px] uppercase tracking-wide text-foreground/55">{sectionLabel}</p>
      )}
      <div
        className={cn(
          "flex gap-1.5",
          isEmpty ? "flex-wrap justify-center" : "overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        )}
      >
        {suggestions.map((suggestion) => (
          <button
            key={suggestion.id}
            type="button"
            disabled={busy}
            onClick={() => sendMessage(suggestion.prompt)}
            className={cn(
              "rounded-full border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1 text-left text-[11px] text-foreground/75 transition-colors hover:bg-foreground/[0.06] hover:text-foreground disabled:opacity-40",
              isEmpty ? "max-w-full" : "max-w-[11rem] shrink-0 truncate"
            )}
          >
            {suggestion.label}
          </button>
        ))}
      </div>
    </div>
  );
}
