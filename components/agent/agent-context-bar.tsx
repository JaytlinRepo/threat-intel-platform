"use client";

import { useAgent } from "@/components/agent/agent-provider";
import { entityLabel } from "@/lib/agent/context";

export function AgentContextBar() {
  const { context } = useAgent();

  return (
    <div className="border-b border-white/[0.06] px-3 py-2">
      <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#D6D8D8]/50">
        Indexed context
      </div>
      <p className="mt-0.5 text-[12px] leading-snug text-[#D6D8D8]/75">{context.summary}</p>
      {context.focus && (
        <p className="mt-1 font-mono text-[11px] text-violet-200/80">
          Focus · {entityLabel(context.focus.kind)} · {context.focus.id}
        </p>
      )}
    </div>
  );
}
