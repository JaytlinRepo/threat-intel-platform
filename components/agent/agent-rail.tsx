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
      aria-label="Investigation agent"
      style={{ width: panelWidth }}
      className={`relative ${AGENT_RAIL_Z_CLASS} flex min-h-0 shrink-0 flex-col border-l border-white/10 bg-[#0F1523]/95 backdrop-blur`}
    >
      <AgentRailResizeHandle onResize={setPanelWidth} onResizeEnd={commitPanelWidth} />

      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.06] px-3 py-1.5">
        <span className="text-[12px] font-medium text-[#D6D8D8]/75">Investigation agent</span>
        <div className="flex items-center gap-1">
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

      <AgentThreadTabs />
      <AgentMessageList />
      <AgentComposer />
    </aside>
  );
}
