"use client";

import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { buildThinkingSteps } from "@/lib/agent/thinking";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import { detectArticleLinkRequest } from "@/lib/agent/article-link";
import { attachmentToMeta, type AgentAttachment } from "@/lib/agent/attachments";
import { ideBeginAgentMessageAction } from "@/lib/ide/actions";
import { isLookupPath } from "@/lib/lookup-product";
import { userFacingError } from "@/lib/user-facing-errors";
import type { AgentInflightState } from "@/components/agent/use-agent-inflight";
import { newMessageId } from "@/components/agent/agent-message-helpers";
import type { AgentMessage, AgentPageContext } from "@/lib/agent/types";
import type { Indicator } from "@/lib/types";

/** Early "warm-up" thinking steps type out at this pace before a real
 *  milestone (planning / searching / writing) can jump ahead of them. */
const WARMUP_LINE_MS = 700;

export interface UseAgentSendParams {
  pathname: string;
  context: AgentPageContext;
  indicators: Indicator[];
  lookupResearch: AgentLookupResearchContext | null;
  inflight: AgentInflightState | null;
  activeThreadIdRef: MutableRefObject<string>;
  inflightAbortRef: MutableRefObject<AbortController | null>;
  thinkingTimerRef: MutableRefObject<number | null>;
  setInflight: Dispatch<SetStateAction<AgentInflightState | null>>;
  cancelInflight: () => void;
  refreshUsage?: () => Promise<void>;
  updateThreadMessages: (threadId: string, updater: (messages: AgentMessage[]) => AgentMessage[]) => void;
  deliverReply: (trimmed: string, threadId: string, signal: AbortSignal) => Promise<void>;
  deliverAttachmentReply: (
    trimmed: string,
    attachments: AgentAttachment[],
    threadId: string,
    signal: AbortSignal
  ) => Promise<void>;
  deliverArticleReply: (
    question: string,
    url: string,
    iocLike: boolean,
    threadId: string,
    signal: AbortSignal
  ) => Promise<void>;
}

export interface UseAgentSendResult {
  sendMessage: (text: string, attachments?: AgentAttachment[]) => void;
}

/**
 * Owns turning composer input into a sent turn: posts the user message,
 * routes to the attachment / article-link / research delivery path, and
 * paces the warm-up thinking-step animation until a real milestone fires.
 */
export function useAgentSend({
  pathname,
  context,
  indicators,
  lookupResearch,
  inflight,
  activeThreadIdRef,
  inflightAbortRef,
  thinkingTimerRef,
  setInflight,
  cancelInflight,
  refreshUsage,
  updateThreadMessages,
  deliverReply,
  deliverAttachmentReply,
  deliverArticleReply,
}: UseAgentSendParams): UseAgentSendResult {
  const sendMessage = useCallback(
    async (text: string, attachments?: AgentAttachment[]) => {
      const trimmed = text.trim();
      const threadId = activeThreadIdRef.current;
      const hasAttachments = Boolean(attachments && attachments.length > 0);
      if ((!trimmed && !hasAttachments) || inflight?.threadId === threadId) return;

      if (isLookupPath(pathname)) {
        try {
          await ideBeginAgentMessageAction();
          await refreshUsage?.();
        } catch (err) {
          await refreshUsage?.();
          const systemMessage: AgentMessage = {
            id: newMessageId(),
            role: "system",
            content: userFacingError(err, "agent"),
            mode: "agent",
            at: new Date().toISOString(),
          };
          updateThreadMessages(threadId, (prev) => [...prev, systemMessage]);
          return;
        }
      }

      cancelInflight();

      // New abort scope for this turn — Stop aborts it to skip the remaining
      // server-action steps (notably the LLM synthesis).
      const abort = new AbortController();
      inflightAbortRef.current = abort;

      const userMessage: AgentMessage = {
        id: newMessageId(),
        role: "user",
        content: trimmed || (hasAttachments ? "Analyze the attached file(s)." : ""),
        mode: "agent",
        at: new Date().toISOString(),
        ...(hasAttachments
          ? { attachments: attachments!.map((a) => attachmentToMeta(a)) }
          : {}),
      };

      updateThreadMessages(threadId, (prev) => [...prev, userMessage]);

      const steps = buildThinkingSteps({
        question: trimmed,
        context,
        indicators,
        lookupResearch,
      });

      setInflight({ threadId, thinking: { steps, activeIndex: 0 } });

      // Attachments take a dedicated multimodal analysis path (OCR / IOC
      // extraction) rather than the text research waterfall.
      if (hasAttachments) {
        void deliverAttachmentReply(userMessage.content, attachments!, threadId, abort.signal);
        return;
      }

      // A dropped article link is fetched and analyzed (summary + IOCs) rather
      // than scored as a URL indicator.
      {
        const articleLink = detectArticleLinkRequest(trimmed);
        if (articleLink) {
          void deliverArticleReply(
            articleLink.instruction,
            articleLink.url,
            articleLink.iocLike,
            threadId,
            abort.signal
          );
          return;
        }
      }

      // Start the real work immediately — it drives the thinking trace forward
      // through actual milestones (planning → searching → writing) as the
      // server actions fire, holding the live spinner until the reply lands.
      void deliverReply(trimmed, threadId, abort.signal);

      // The autonomous timer only animates the early "warm-up" steps (reading
      // the question, reviewing the session) up to the first milestone-driven
      // step, so it never races ahead of what the agent is actually doing.
      const milestoneIds = new Set(["tools", "web", "articles", "summarize", "reply", "plan"]);
      const firstMilestone = steps.findIndex((s) => milestoneIds.has(s.id));
      const warmupCap = (firstMilestone === -1 ? steps.length - 1 : firstMilestone) - 1;
      if (warmupCap <= 0) return;

      // Pace the warm-up so each early thought has time to visibly type out
      // (~700ms/line). Real milestones can still jump ahead of it at any time.
      let activeIndex = 0;
      const tick = () => {
        if (activeIndex >= warmupCap) return;
        activeIndex += 1;
        setInflight((current) =>
          current?.threadId === threadId &&
          current.thinking &&
          current.thinking.activeIndex < activeIndex
            ? { threadId, thinking: { steps: current.thinking.steps, activeIndex } }
            : current
        );
        if (activeIndex < warmupCap) {
          thinkingTimerRef.current = window.setTimeout(tick, WARMUP_LINE_MS);
        }
      };
      thinkingTimerRef.current = window.setTimeout(tick, WARMUP_LINE_MS);
    },
    [
      inflight,
      context,
      indicators,
      pathname,
      cancelInflight,
      updateThreadMessages,
      deliverReply,
      deliverAttachmentReply,
      deliverArticleReply,
      lookupResearch,
      refreshUsage,
      activeThreadIdRef,
      inflightAbortRef,
      thinkingTimerRef,
      setInflight,
    ]
  );

  return { sendMessage };
}
