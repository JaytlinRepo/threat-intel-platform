"use client";

import { AgentComposer } from "@/components/agent/agent-composer";
import { AgentRailResizeHandle } from "@/components/agent/agent-rail-resize-handle";
import { AgentThreadTabs } from "@/components/agent/agent-thread-tabs";
import { useAgent } from "@/components/agent/agent-provider";
import { AgentMessageList } from "@/components/agent/agent-message-list";
import { AGENT_RAIL_Z_CLASS } from "@/lib/agent/rail-layout";
import { Maximize2, Minimize2, Trash2, X } from "lucide-react";

export function AgentRail() {
  const {
    open,
    expanded,
    panelWidth,
    setOpen,
    setExpanded,
    setPanelWidth,
    commitPanelWidth,
    clearThread,
  } = useAgent();

  if (!open) return null;

  return (
    <aside
      aria-label="Agent"
      style={{ width: panelWidth }}
      className={`relative ${AGENT_RAIL_Z_CLASS} flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden border-l border-foreground/10 bg-background/90 backdrop-blur-xl`}
    >
      <AgentRailResizeHandle onResize={setPanelWidth} onResizeEnd={commitPanelWidth} />

      <header className="flex shrink-0 items-center gap-1 border-b border-foreground/[0.08] px-2.5 py-2">
        <AgentThreadTabs className="min-w-0 flex-1" />
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-label={expanded ? "Collapse panel" : "Expand panel"}
            className="rounded-full p-1.5 text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={clearThread}
            aria-label="Clear conversation"
            className="rounded-full p-1.5 text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close agent"
            className="rounded-full p-1.5 text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <AgentMessageList />
      <AgentComposer />
    </aside>
  );
}
