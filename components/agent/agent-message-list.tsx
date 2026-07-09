"use client";

import { useEffect, useRef, useState } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { AgentCitationBubbles } from "@/components/agent/agent-citation-bubbles";
import { AgentSuggestionChips } from "@/components/agent/agent-suggestion-chips";
import { AgentThinking } from "@/components/agent/agent-thinking";
import { agentSuggestionHeadline } from "@/lib/agent/context-suggestions";
import { lookupSuggestionSectionLabel } from "@/lib/agent/lookup-suggestions";
import type { AgentMessage } from "@/lib/agent/types";
import {
  extractLegacyWebCitations,
  stripLegacyWebDumpFromContent,
} from "@/lib/agent/lookup-deliver";
import { cn } from "@/lib/utils";

/**
 * Progressive "writing" reveal for a freshly generated assistant message —
 * the Claude/Cursor typewriter effect. Server actions return the full string,
 * so we animate the reveal client-side. Keyed on message id so re-renders and
 * appended follow-ups never restart it.
 */
function useTypewriter(id: string, full: string, active: boolean) {
  const [count, setCount] = useState(active ? 0 : full.length);
  const fullRef = useRef(full);
  fullRef.current = full;

  useEffect(() => {
    if (!active) {
      setCount(fullRef.current.length);
      return;
    }
    setCount(0);
    const interval = window.setInterval(() => {
      setCount((c) => {
        const len = fullRef.current.length;
        if (c >= len) return c; // caught up — idle until more text arrives
        const step = Math.max(2, Math.ceil(len / 110)); // ~1.8s regardless of length
        return Math.min(len, c + step);
      });
    }, 16);
    return () => window.clearInterval(interval);
  }, [id, active]);

  const caughtUp = count >= full.length;
  return { shown: caughtUp ? full : full.slice(0, count), done: caughtUp };
}

/** Drop a dangling "**" so a mid-stream bold marker renders as plain text. */
function sanitizePartialMarkdown(text: string): string {
  const markers = text.match(/\*\*/g)?.length ?? 0;
  if (markers % 2 === 0) return text;
  const last = text.lastIndexOf("**");
  return text.slice(0, last) + text.slice(last + 2);
}

function renderInlineMarkdown(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`${keyPrefix}-b-${index}`} className="font-medium text-[#D6D8D8]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${index}`}>{part}</span>;
  });
}

function SimpleMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);

  return (
    <div className="min-w-0 space-y-2.5 break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed text-[#D6D8D8]/88">
      {blocks.map((block, blockIndex) => {
        const lines = block.split("\n");
        const isBulletList = lines.every(
          (line) => line.trim() === "" || /^[•\-]\s/.test(line.trim())
        );

        if (isBulletList && lines.some((line) => /^[•\-]\s/.test(line.trim()))) {
          return (
            <ul key={`block-${blockIndex}`} className="space-y-1.5 pl-0.5">
              {lines
                .filter((line) => /^[•\-]\s/.test(line.trim()))
                .map((line, lineIndex) => (
                  <li key={`line-${blockIndex}-${lineIndex}`} className="flex gap-2">
                    <span className="shrink-0 text-[#D6D8D8]/40">·</span>
                    <span>{renderInlineMarkdown(line.replace(/^[•\-]\s*/, ""), `li-${blockIndex}-${lineIndex}`)}</span>
                  </li>
                ))}
            </ul>
          );
        }

        return (
          <p key={`block-${blockIndex}`} className="whitespace-pre-wrap">
            {renderInlineMarkdown(block, `p-${blockIndex}`)}
          </p>
        );
      })}
    </div>
  );
}

function MessageContentWithCitations({ message }: { message: AgentMessage }) {
  const legacyCitations =
    !message.citations?.length && message.content.includes("https://")
      ? extractLegacyWebCitations(message.content)
      : [];
  const citations = message.citations?.length ? message.citations : legacyCitations;
  const content =
    legacyCitations.length > 0
      ? stripLegacyWebDumpFromContent(message.content) || "Public references from open sources:"
      : message.content;

  if (!citations?.length) {
    return <SimpleMarkdown text={content} />;
  }

  const anchor = content.includes("**From the open web**")
    ? "**From the open web**"
    : content.includes("**External references**")
      ? "**External references**"
      : null;

  if (!anchor) {
    return (
      <>
        <SimpleMarkdown text={content} />
        <AgentCitationBubbles citations={citations} />
      </>
    );
  }

  const anchorIndex = content.indexOf(anchor);
  const lineEnd = content.indexOf("\n", anchorIndex);
  const headEnd = lineEnd === -1 ? content.length : lineEnd;
  const before = content.slice(0, headEnd);
  const after = content.slice(headEnd).trim();

  return (
    <>
      <SimpleMarkdown text={before} />
      <AgentCitationBubbles citations={citations} />
      {after ? <SimpleMarkdown text={after} /> : null}
    </>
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
          className="min-w-0 break-words [overflow-wrap:anywhere] rounded-md border border-white/10 bg-white/[0.02] px-2.5 py-2"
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

function MessageBubble({ message, stream }: { message: AgentMessage; stream?: boolean }) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const isAssistant = message.role === "assistant";

  const { shown, done } = useTypewriter(
    message.id,
    message.content,
    Boolean(stream) && isAssistant
  );
  const isWriting = Boolean(stream) && isAssistant && !done;

  return (
    <div
      className={cn(
        "flex w-full min-w-0",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "min-w-0 max-w-[95%] break-words [overflow-wrap:anywhere] rounded-lg px-3 py-2",
          !isUser && !isSystem && "animate-in fade-in-0 slide-in-from-bottom-1 duration-300",
          isUser && "bg-violet-500/15 border border-violet-400/20",
          message.role === "assistant" && "bg-white/[0.03] border border-white/[0.06]",
          isSystem && "bg-white/[0.02] border border-dashed border-white/10"
        )}
      >
        {isSystem ? (
          <p className="min-w-0 break-words [overflow-wrap:anywhere] text-[12px] text-[#D6D8D8]/65">
            {message.content}
          </p>
        ) : isWriting ? (
          <div className="min-w-0">
            <SimpleMarkdown text={sanitizePartialMarkdown(shown)} />
            <span
              className="ml-0.5 inline-block h-[0.95em] w-[2px] translate-y-[2px] animate-pulse bg-[#D6D8D8]/70 align-baseline"
              aria-hidden
            />
          </div>
        ) : (
          <MessageContentWithCitations message={message} />
        )}
        {!isWriting && message.proposedActions && <ProposedActions message={message} />}
        {!isWriting && message.toolSteps && message.toolSteps.length > 0 && (
          <div className="mt-2 min-w-0 space-y-1">
            <p className="text-[10px] uppercase tracking-wide text-[#D6D8D8]/55">Tools</p>
            <ul className="space-y-1">
              {message.toolSteps.map((toolStep) => (
                <li
                  key={toolStep.id}
                  className="min-w-0 break-words [overflow-wrap:anywhere] rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1 text-[11px] text-[#D6D8D8]/70"
                >
                  <span className="block font-medium text-[#D6D8D8]/85">{toolStep.label}</span>
                  {toolStep.detail ? (
                    <span className="mt-0.5 block text-[#D6D8D8]/55">{toolStep.detail}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function AgentMessageList() {
  const { messages, busy, thinking, context, contextSuggestions, lookupResearch } = useAgent();
  const endRef = useRef<HTMLDivElement>(null);

  // Messages present on mount are history — never "write" them out. Only the
  // newest assistant message that arrived this session streams.
  const historyIdsRef = useRef<Set<string> | null>(null);
  if (historyIdsRef.current === null) {
    historyIdsRef.current = new Set(messages.map((m) => m.id));
  }
  const lastMessage = messages[messages.length - 1];
  const streamingId =
    lastMessage &&
    lastMessage.role === "assistant" &&
    !historyIdsRef.current.has(lastMessage.id)
      ? lastMessage.id
      : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, thinking, streamingId]);

  if (messages.length === 0 && !busy) {
    const isLookup = context.surface === "analyst_ide";
    return (
      <div className="flex flex-1 flex-col justify-center gap-4 px-4 py-8">
        <div className="text-center">
          <p className="text-[13px] text-[#D6D8D8]/70">
            {agentSuggestionHeadline(context, lookupResearch)}
          </p>
          <p className="mt-1 text-[12px] text-[#D6D8D8]/55">
            {isLookup
              ? "Ask about your lookup, threat actors, CVEs, malware — or click a suggestion to pivot your history."
              : "Click a suggestion or ask about what's on screen."}
          </p>
        </div>
        <AgentSuggestionChips suggestions={contextSuggestions} variant="empty" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-3 py-3">
      {messages.map((message) => (
        <MessageBubble
          key={message.id}
          message={message}
          stream={message.id === streamingId}
        />
      ))}
      {thinking && <AgentThinking thinking={thinking} />}
      <div ref={endRef} />
    </div>
  );
}
