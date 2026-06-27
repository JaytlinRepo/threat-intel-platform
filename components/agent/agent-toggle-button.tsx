"use client";

import { useAgent } from "@/components/agent/agent-provider";
import { cn } from "@/lib/utils";
import { Sparkles } from "lucide-react";

export function AgentToggleButton({ className }: { className?: string }) {
  const { open, toggleOpen } = useAgent();

  return (
    <button
      type="button"
      onClick={toggleOpen}
      aria-pressed={open}
      aria-label={open ? "Close agent" : "Open agent"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[13px] transition-colors",
        open
          ? "border-violet-400/35 bg-violet-500/10 text-violet-100"
          : "border-white/10 bg-transparent text-[#D6D8D8]/70 hover:border-white/15 hover:text-[#D6D8D8]",
        className
      )}
    >
      <Sparkles className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Agent</span>
    </button>
  );
}
