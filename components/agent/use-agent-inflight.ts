"use client";

import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { AgentThinkingState } from "@/lib/agent/types";

export interface AgentInflightState {
  threadId: string;
  thinking: AgentThinkingState | null;
}

export interface UseAgentInflightResult {
  inflight: AgentInflightState | null;
  setInflight: Dispatch<SetStateAction<AgentInflightState | null>>;
  thinkingTimerRef: MutableRefObject<number | null>;
  inflightAbortRef: MutableRefObject<AbortController | null>;
  /** Cancel the in-flight agent turn — discards the pending reply and re-enables
   *  the composer (the user submitted, then changed their mind). */
  cancelInflight: () => void;
  reportMilestone: (threadId: string, kind: "planning" | "searching" | "writing", detail?: string) => void;
}

/**
 * Owns the in-flight turn's thinking trace and abort scope: the "thinking"
 * steps shown while the agent works, cancellation, and the milestone-driven
 * animation that advances those steps as real server-action steps fire.
 */
export function useAgentInflight(): UseAgentInflightResult {
  const [inflight, setInflight] = useState<AgentInflightState | null>(null);
  const thinkingTimerRef = useRef<number | null>(null);
  /** Aborts the in-flight turn's remaining server-action steps (web search /
   *  LLM synthesis) so cancelling doesn't burn compute on a discarded reply. */
  const inflightAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      if (thinkingTimerRef.current !== null) {
        window.clearTimeout(thinkingTimerRef.current);
      }
    };
  }, []);

  const cancelInflight = useCallback(() => {
    if (thinkingTimerRef.current !== null) {
      window.clearTimeout(thinkingTimerRef.current);
      thinkingTimerRef.current = null;
    }
    // Abort the turn's remaining server-action steps (skips the LLM synthesis
    // if it hasn't fired yet) and stop the client waiting on any in-flight call.
    inflightAbortRef.current?.abort();
    inflightAbortRef.current = null;
    setInflight(null);
  }, []);

  // Advance the thinking trace from a REAL process milestone (a server action
  // firing), not a fixed timer — so the animation reflects what the agent is
  // actually doing and stays live on the current stage until the reply lands.
  const reportMilestone = useCallback(
    (threadId: string, kind: "planning" | "searching" | "writing", detail?: string) => {
      const meta = {
        planning: { id: "tools", label: "Planning the approach" },
        searching: { id: "web", label: "Searching the web" },
        writing: { id: "reply", label: "Drafting a clear reply" },
      }[kind];
      setInflight((current) => {
        if (current?.threadId !== threadId || !current.thinking) return current;
        const steps = current.thinking.steps.map((s) => ({ ...s }));
        let idx = steps.findIndex((s) => s.id === meta.id);
        if (idx === -1) {
          const replyIdx = steps.findIndex((s) => s.id === "reply");
          const inserted = { id: meta.id, label: meta.label, ...(detail ? { detail } : {}) };
          if (kind !== "writing" && replyIdx !== -1) {
            steps.splice(replyIdx, 0, inserted);
            idx = replyIdx;
          } else {
            steps.push(inserted);
            idx = steps.length - 1;
          }
        } else if (detail) {
          steps[idx] = { ...steps[idx], detail };
        }
        // Never regress the animation to an earlier stage.
        const activeIndex = Math.max(current.thinking.activeIndex, idx);
        return { threadId, thinking: { steps, activeIndex } };
      });
    },
    []
  );

  return { inflight, setInflight, thinkingTimerRef, inflightAbortRef, cancelInflight, reportMilestone };
}
