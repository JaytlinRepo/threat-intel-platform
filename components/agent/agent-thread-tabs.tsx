"use client";

import { useAgent } from "@/components/agent/agent-provider";
import { cn } from "@/lib/utils";
import { Plus, X } from "lucide-react";

export function AgentThreadTabs() {
  const { threads, activeThreadId, switchThread, createThread, closeThread, busy } = useAgent();

  if (threads.length < 2) return null;

  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-white/[0.06] px-2 py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {threads.map((thread) => {
          const active = thread.id === activeThreadId;
          return (
            <div
              key={thread.id}
              className={cn(
                "group flex max-w-[9rem] shrink-0 items-center rounded-md border text-[11px]",
                active
                  ? "border-white/15 bg-white/[0.06] text-[#D6D8D8]"
                  : "border-transparent text-[#D6D8D8]/60 hover:bg-white/[0.04] hover:text-[#D6D8D8]/85"
              )}
            >
              <button
                type="button"
                onClick={() => switchThread(thread.id)}
                disabled={busy && !active}
                className="min-w-0 flex-1 truncate px-2 py-1 text-left"
                title={thread.title}
              >
                {thread.title}
              </button>
              {(threads.length > 1 || thread.messages.length > 0) && (
                <button
                  type="button"
                  onClick={() => closeThread(thread.id)}
                  aria-label={`Close ${thread.title}`}
                  className={cn(
                    "rounded-r-md p-1 text-[#D6D8D8]/45 hover:bg-white/[0.08] hover:text-[#D6D8D8]",
                    active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  )}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={createThread}
        aria-label="New chat tab"
        className="shrink-0 rounded-md p-1.5 text-[#D6D8D8]/60 hover:bg-white/[0.06] hover:text-[#D6D8D8]"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
