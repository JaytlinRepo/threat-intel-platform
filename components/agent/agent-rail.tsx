"use client";

import { AgentComposer } from "@/components/agent/agent-composer";
import { AgentContextBar } from "@/components/agent/agent-context-bar";
import { AgentControls } from "@/components/agent/agent-controls";
import { AgentModelPicker } from "@/components/agent/agent-model-picker";
import { useAgent } from "@/components/agent/agent-provider";
import { AgentMessageList } from "@/components/agent/agent-message-list";
import { cn } from "@/lib/utils";
import { Maximize2, Minimize2, Trash2, X } from "lucide-react";

export function AgentRail() {
  const { open, expanded, setOpen, setExpanded, clearThread } = useAgent();

  if (!open) return null;

  return (
    <aside
      aria-label="Investigation agent"
      className={cn(
        "flex min-h-0 shrink-0 flex-col border-l border-white/10 bg-[#0F1523]/95 backdrop-blur",
        expanded ? "w-[min(560px,42vw)]" : "w-[min(380px,34vw)]"
      )}
    >
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-white/[0.06] px-3 py-2.5">
        <div className="min-w-0 space-y-2">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#D6D8D8]/55">
              Investigation agent
            </div>
            <p className="text-[12px] text-[#D6D8D8]/60">
              Ask questions or let the agent act on your current view.
            </p>
          </div>
          <AgentControls />
          <AgentModelPicker />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-label={expanded ? "Collapse panel" : "Expand panel"}
            className="rounded-md p-1.5 text-[#D6D8D8]/60 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={clearThread}
            aria-label="Clear conversation"
            className="rounded-md p-1.5 text-[#D6D8D8]/60 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close agent"
            className="rounded-md p-1.5 text-[#D6D8D8]/60 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <AgentContextBar />
      <AgentMessageList />
      <AgentComposer />
    </aside>
  );
}
