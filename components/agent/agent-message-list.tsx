"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAgent } from "@/components/agent/agent-provider";
import { AgentCitationBubbles } from "@/components/agent/agent-citation-bubbles";
import { AgentSuggestionChips } from "@/components/agent/agent-suggestion-chips";
import { AgentThinking } from "@/components/agent/agent-thinking";
import { AgentToolSteps } from "@/components/agent/agent-tool-steps";
import { CopyValueButton } from "@/components/ui/copy-value-button";
import { useLocale } from "@/components/i18n/locale-provider";
import { translatedLookupSuggestionHeadline } from "@/lib/i18n/lookup-headlines";
import type { AgentMessage } from "@/lib/agent/types";
import { AgentMessageAttachments } from "@/components/agent/agent-attachments";
import { AgentInlineCard } from "@/components/agent/agent-inline-card";
import { isVxCardBlock, parseVxCardBlock } from "@/lib/agent/inline-card";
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

// Inline: ![img](https://…), `code`, **bold**, *italic*/_italic_, [links](https://…).
// Renders the real elements so markers never show raw. Image/link URLs are
// restricted to http(s); stray markers fall back to plain text.
const INLINE_RE =
  /(!\[[^\]]*\]\(https?:\/\/[^)\s]+\))|(`[^`]+`)|(\[[^\]]+\]\(https?:\/\/[^)\s]+\))|(\*\*[^*]+\*\*|__[^_]+__)|(\*(?!\s)[^*]+\*|_(?!\s)[^_]+_)/g;

function renderInlineMarkdown(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  let i = 0;
  let match: RegExpExecArray | null;
  INLINE_RE.lastIndex = 0;
  while ((match = INLINE_RE.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const tok = match[0];
    const key = `${keyPrefix}-${i++}`;
    if (match[1]) {
      const m = /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/.exec(tok);
      if (m) {
        nodes.push(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={key}
            src={m[2]}
            alt={m[1] || ""}
            loading="lazy"
            className="my-2 block max-h-72 max-w-full rounded-lg border border-foreground/10"
          />
        );
      }
    } else if (match[2]) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-foreground/[0.07] px-1 py-0.5 font-mono text-[12px] text-foreground/90"
        >
          {tok.slice(1, -1)}
        </code>
      );
    } else if (match[3]) {
      const m = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/.exec(tok);
      if (m) {
        nodes.push(
          <a
            key={key}
            href={m[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-400 underline underline-offset-2 hover:text-sky-300"
          >
            {m[1]}
          </a>
        );
      }
    } else if (match[4]) {
      nodes.push(
        <strong key={key} className="font-medium text-foreground">
          {tok.replace(/^\*\*|\*\*$|^__|__$/g, "")}
        </strong>
      );
    } else if (match[5]) {
      nodes.push(<em key={key}>{tok.replace(/^[*_]|[*_]$/g, "")}</em>);
    }
    last = INLINE_RE.lastIndex;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const LIST_ITEM_RE = /^([•\-*]|\d+\.)\s+(.*)$/;
const ORDERED_ITEM_RE = /^\d+\.\s/;

/** One markdown block → runs of paragraphs and (ordered/unordered) lists, so a
 *  lead-in line followed by bullets renders as text + a real list, not raw dashes. */
function renderMarkdownBlock(block: string, keyBase: string): ReactNode[] {
  const lines = block.split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  let seg = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (LIST_ITEM_RE.test(trimmed)) {
      const ordered = ORDERED_ITEM_RE.test(trimmed);
      const items: string[] = [];
      while (
        i < lines.length &&
        LIST_ITEM_RE.test(lines[i].trim()) &&
        ORDERED_ITEM_RE.test(lines[i].trim()) === ordered
      ) {
        items.push(lines[i].trim().replace(LIST_ITEM_RE, "$2"));
        i++;
      }
      const ListTag = ordered ? "ol" : "ul";
      out.push(
        <ListTag
          key={`${keyBase}-${seg++}`}
          className={cn(
            "my-1 space-y-1 pl-5 marker:text-foreground/40",
            ordered ? "list-decimal" : "list-disc"
          )}
        >
          {items.map((it, idx) => (
            <li key={idx} className="pl-0.5">
              {renderInlineMarkdown(it, `${keyBase}-${seg}-${idx}`)}
            </li>
          ))}
        </ListTag>
      );
    } else {
      const para: string[] = [];
      while (i < lines.length && !LIST_ITEM_RE.test(lines[i].trim())) {
        para.push(lines[i]);
        i++;
      }
      const txt = para.join("\n").trim();
      if (txt) {
        out.push(
          <p key={`${keyBase}-${seg++}`} className="whitespace-pre-wrap">
            {renderInlineMarkdown(txt, `${keyBase}-${seg}`)}
          </p>
        );
      }
    }
  }
  return out;
}

function SimpleMarkdown({ text }: { text: string }) {
  const blocks = text.split(/\n\n+/);
  return (
    <div className="min-w-0 space-y-2.5 break-words [overflow-wrap:anywhere] text-[13px] leading-relaxed text-foreground/88">
      {blocks.map((block, blockIndex) => {
        if (isVxCardBlock(block)) {
          const card = parseVxCardBlock(block);
          // Render a real card; a malformed fence is dropped rather than shown raw.
          return card ? <AgentInlineCard key={`block-${blockIndex}`} card={card} /> : null;
        }
        return (
          <div key={`block-${blockIndex}`} className="space-y-2">
            {renderMarkdownBlock(block, `b${blockIndex}`)}
          </div>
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

  // Legacy replies used an anchor line to position citation chips mid-message.
  const anchor = content.includes("**From the open web**")
    ? "**From the open web**"
    : content.includes("**External references**")
      ? "**External references**"
      : null;

  if (anchor) {
    const anchorIndex = content.indexOf(anchor);
    const lineEnd = content.indexOf("\n", anchorIndex);
    const headEnd = lineEnd === -1 ? content.length : lineEnd;
    const before = content.slice(0, anchorIndex).trimEnd();
    const after = content.slice(headEnd).trim();

    return (
      <>
        {before ? <SimpleMarkdown text={before} /> : null}
        <AgentCitationBubbles citations={citations} />
        {after ? <SimpleMarkdown text={after} /> : null}
      </>
    );
  }

  return (
    <>
      <SimpleMarkdown text={content} />
      <AgentCitationBubbles citations={citations} />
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
          className="min-w-0 break-words [overflow-wrap:anywhere] rounded-xl border border-foreground/10 bg-foreground/[0.02] px-2.5 py-2"
        >
          <div className="text-[12px] font-medium text-foreground/90">{action.label}</div>
          {action.detail && (
            <p className="mt-0.5 text-[11px] text-foreground/55">{action.detail}</p>
          )}
          {permission === "confirm" && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => approveAction(message.id, action.id)}
                className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => rejectAction(message.id, action.id)}
                className="rounded-full border border-foreground/15 px-2.5 py-1 text-[11px] text-foreground/75"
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
  const { t } = useLocale();
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const isAssistant = message.role === "assistant";

  const { shown, done } = useTypewriter(
    message.id,
    message.content,
    Boolean(stream) && isAssistant
  );
  const isWriting = Boolean(stream) && isAssistant && !done;
  const canCopy = !isSystem && !isWriting && message.content.trim().length > 0;

  return (
    <div
      className={cn(
        "flex w-full min-w-0",
        isUser ? "justify-end" : "justify-start"
      )}
    >
      <div
        className={cn(
          "group relative min-w-0 max-w-[95%] break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5",
          canCopy && "pr-7",
          !isUser && !isSystem && "animate-in fade-in-0 slide-in-from-bottom-1 duration-300",
          isUser && "border border-foreground/12 bg-foreground/[0.08]",
          message.role === "assistant" && "border border-foreground/[0.08] bg-foreground/[0.03]",
          isSystem && "border border-dashed border-foreground/10 bg-foreground/[0.02]"
        )}
      >
        {canCopy ? (
          <CopyValueButton
            value={message.content}
            label={t("agent.copyMessage")}
            size="sm"
            variant="ghost"
            className="absolute right-1 top-1 z-10 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-55"
          />
        ) : null}
        {message.attachments && message.attachments.length > 0 && (
          <AgentMessageAttachments attachments={message.attachments} />
        )}
        {isSystem ? (
          <p className="min-w-0 break-words [overflow-wrap:anywhere] text-[12px] text-foreground/65">
            {message.content}
          </p>
        ) : isWriting ? (
          <div className="min-w-0">
            <SimpleMarkdown text={sanitizePartialMarkdown(shown)} />
            <span
              className="ml-0.5 inline-block h-[0.95em] w-[2px] translate-y-[2px] animate-pulse bg-primary/70 align-baseline"
              aria-hidden
            />
          </div>
        ) : (
          <MessageContentWithCitations message={message} />
        )}
        {!isWriting && message.proposedActions && <ProposedActions message={message} />}
        {!isWriting && message.toolSteps && message.toolSteps.length > 0 ? (
          <AgentToolSteps steps={message.toolSteps} />
        ) : null}
      </div>
    </div>
  );
}

export function AgentMessageList() {
  const { messages, busy, thinking, context, contextSuggestions, lookupResearch } = useAgent();
  const { t } = useLocale();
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
      <div className="flex flex-1 flex-col justify-center gap-5 px-5 py-10">
        <div className="text-center">
          <p className="text-[15px] font-medium text-foreground">
            {isLookup
              ? translatedLookupSuggestionHeadline(t, context, lookupResearch)
              : t("agent.empty.assistant")}
          </p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/55">
            {isLookup ? t("agent.empty.subtitleLookup") : t("agent.empty.subtitleDefault")}
          </p>
        </div>
        <AgentSuggestionChips suggestions={contextSuggestions} variant="empty" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden px-3.5 py-3">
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
