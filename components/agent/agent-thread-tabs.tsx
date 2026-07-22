"use client";

import { useAgent } from "@/components/agent/agent-provider";
import { cn } from "@/lib/utils";
import { Plus, X } from "lucide-react";

export function AgentThreadTabs({ className }: { className?: string }) {
  const { threads, activeThreadId, switchThread, createThread, closeThread, busy } = useAgent();

  return (
    <div className={cn("flex min-w-0 items-center gap-1", className)}>
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {threads.map((thread) => {
          const active = thread.id === activeThreadId;
          const canClose = threads.length > 1 || thread.messages.length > 0;

          return (
            <div
              key={thread.id}
              className={cn(
                "group flex max-w-[9rem] shrink-0 items-center rounded-full border text-[11px]",
                active
                  ? "border-foreground/15 bg-foreground/[0.06] dark:bg-black/40 text-foreground"
                  : "border-transparent text-foreground/60 hover:bg-foreground/[0.04] hover:text-foreground/85"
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
              {canClose && (
                <button
                  type="button"
                  onClick={() => closeThread(thread.id)}
                  aria-label={`Close ${thread.title}`}
                  className={cn(
                    "rounded-full p-1 text-foreground/45 hover:bg-foreground/[0.08] hover:text-foreground",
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
        className="shrink-0 rounded-full p-1.5 text-foreground/55 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
