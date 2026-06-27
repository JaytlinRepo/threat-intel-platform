"use client";

import { useEffect, useRef } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import type { AgentMessage } from "@/lib/agent/types";
import { cn } from "@/lib/utils";
import { ChevronDown, Loader2 } from "lucide-react";

function SimpleMarkdown({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[#D6D8D8]/88">
      {parts.map((part, i) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return (
            <strong key={i} className="font-medium text-[#D6D8D8]">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

function ToolSteps({ steps }: { steps: NonNullable<AgentMessage["toolSteps"]> }) {
  return (
    <div className="mt-2 space-y-1">
      {steps.map((step) => (
        <details
          key={step.id}
          className="group rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1.5"
          open={step.expanded}
        >
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[12px] text-[#D6D8D8]/65">
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-0 -rotate-90" />
            {step.label}
          </summary>
          {step.detail && (
            <p className="mt-1 pl-5 text-[11px] leading-snug text-[#D6D8D8]/55">{step.detail}</p>
          )}
        </details>
      ))}
    </div>
  );
}

function ProposedActions({
  message,
}: {
  message: AgentMessage;
}) {
  const { approveAction, rejectAction, permission } = useAgent();
  if (!message.proposedActions?.length) return null;

  return (
    <div className="mt-2 space-y-1.5">
      {message.proposedActions.map((action) => (
        <div
          key={action.id}
          className="rounded-md border border-white/10 bg-white/[0.02] px-2.5 py-2"
        >
          <div className="text-[12px] font-medium text-[#D6D8D8]/90">{action.label}</div>
          {action.detail && (
            <p className="mt-0.5 text-[11px] text-[#D6D8D8]/55">{action.detail}</p>
          )}
          {action.status === "pending" && permission === "confirm" && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => approveAction(message.id, action.id)}
                className="rounded-md bg-[#D6D8D8] px-2 py-1 text-[11px] font-medium text-[#0F1523]"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => rejectAction(message.id, action.id)}
                className="rounded-md border border-white/15 px-2 py-1 text-[11px] text-[#D6D8D8]/75"
              >
                Dismiss
              </button>
            </div>
          )}
          {action.status !== "pending" && (
            <div
              className={cn(
                "mt-1.5 text-[10px] uppercase tracking-widest",
                action.status === "executed" && "text-emerald-300/80",
                action.status === "failed" && "text-rose-300/80",
                action.status === "rejected" && "text-[#D6D8D8]/45",
                action.status === "approved" && "text-sky-300/80"
              )}
            >
              {action.status}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function MessageBubble({ message }: { message: AgentMessage }) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  return (
    <div
      className={cn(
        "flex",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "max-w-[95%] rounded-lg px-3 py-2",
          isUser && "bg-violet-500/15 border border-violet-400/20",
          message.role === "assistant" && "bg-white/[0.03] border border-white/[0.06]",
          isSystem && "bg-white/[0.02] border border-dashed border-white/10"
        )}
      >
        {isSystem ? (
          <p className="text-[12px] text-[#D6D8D8]/65">{message.content}</p>
        ) : (
          <SimpleMarkdown text={message.content} />
        )}
        {message.toolSteps && message.toolSteps.length > 0 && <ToolSteps steps={message.toolSteps} />}
        {message.proposedActions && <ProposedActions message={message} />}
      </div>
    </div>
  );
}

export function AgentMessageList() {
  const { messages, busy, mode } = useAgent();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  if (messages.length === 0 && !busy) {
    return (
      <div className="flex flex-1 flex-col justify-center px-4 py-8 text-center">
        <p className="text-[14px] text-[#D6D8D8]/75">
          {mode === "ask"
            ? "Ask anything about platform data. Open-source context can augment answers."
            : "Agent mode can search, navigate, generate reports, and edit records you approve."}
        </p>
        <p className="mt-2 text-[12px] text-[#D6D8D8]/50">
          Context updates as you move through the app — like Cursor tracking your open file.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} />
      ))}
      {busy && (
        <div className="flex items-center gap-2 text-[12px] text-[#D6D8D8]/55">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Working…
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}
