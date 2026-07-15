"use client";

import { useAgent } from "@/components/agent/agent-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  agentContextReferenceDetail,
  formatAgentContextReference,
} from "@/lib/agent/context-reference";
import { Crosshair } from "lucide-react";

export function AgentContextReference() {
  const { context } = useAgent();
  const label = formatAgentContextReference(context);
  const detail = agentContextReferenceDetail(context);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Agent context: ${label}`}
          className="inline-flex max-w-[11rem] items-center gap-1 truncate rounded-md border border-foreground/10 bg-foreground/[0.03] px-2 py-0.5 text-[10px] text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground/90"
        >
          <Crosshair className="h-3 w-3 shrink-0 opacity-60" />
          <span className="truncate">{label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-[16rem] border-foreground/10 bg-popover p-2.5">
        <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-foreground/50">
          Agent is looking at
        </p>
        <ul className="mt-1.5 space-y-1">
          {detail.map((line) => (
            <li key={line} className="text-[12px] leading-snug text-foreground/80">
              {line}
            </li>
          ))}
        </ul>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
