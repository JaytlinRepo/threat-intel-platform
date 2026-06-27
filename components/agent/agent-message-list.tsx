"use client";

import { useEffect, useRef } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { AgentThinking } from "@/components/agent/agent-thinking";
import { capabilityExamples } from "@/lib/agent/capabilities";
import type { AgentMessage } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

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

function ProposedActions({
  message,
}: {
  message: AgentMessage;
}) {
  const { approveAction, rejectAction, permission } = useAgent();
  const pending = message.proposedActions?.filter((action) => action.status === "pending") ?? [];
  if (!pending.length) return null;

  return (
    <div className="mt-2 space-y-1.5">
      {pending.map((action) => (
        <div
          key={action.id}
          className="rounded-md border border-white/10 bg-white/[0.02] px-2.5 py-2"
        >
          <div className="text-[12px] font-medium text-[#D6D8D8]/90">{action.label}</div>
          {action.detail && (
            <p className="mt-0.5 text-[11px] text-[#D6D8D8]/55">{action.detail}</p>
          )}
          {permission === "confirm" && (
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
        {message.proposedActions && <ProposedActions message={message} />}
      </div>
    </div>
  );
}

export function AgentMessageList() {
  const { messages, busy, thinking, mode } = useAgent();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, thinking]);

  if (messages.length === 0 && !busy) {
    return (
      <div className="flex flex-1 flex-col justify-center px-4 py-8 text-center">
        <p className="text-[14px] text-[#D6D8D8]/75">
          {mode === "ask"
            ? "Ask about what's on screen, or have me take you somewhere."
            : "Search, navigate, build cases, submit IOCs, enrich, and report — all from here."}
        </p>
        <p className="mt-2 text-[12px] text-[#D6D8D8]/45">
          Try: {capabilityExamples().slice(0, 3).join(" · ")}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} />
      ))}
      {thinking && <AgentThinking thinking={thinking} />}
      <div ref={endRef} />
    </div>
  );
}
