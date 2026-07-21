"use client";

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  AGENT_RAIL_WIDTH_DEFAULT,
  AGENT_RAIL_WIDTH_EXPANDED,
  clampAgentRailWidth,
  resolveAgentRailWidth,
} from "@/lib/agent/rail-width";
import { AGENT_RAIL_WIDTH_CSS_VAR } from "@/lib/agent/rail-layout";
import { loadAgentSession, saveAgentSession, createAgentThread, resolveThreadTitle } from "@/lib/agent/storage";
import type { AgentMessage, AgentPermissionMode, AgentThread } from "@/lib/agent/types";
import { initialThreadState } from "@/components/agent/agent-message-helpers";

export interface UseAgentSessionParams {
  currentTenantId: string;
  /** Discards any pending reply for the thread being left/replaced. */
  cancelInflight: () => void;
}

export interface UseAgentSessionResult {
  open: boolean;
  expanded: boolean;
  panelWidth: number;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
  activeThreadIdRef: MutableRefObject<string>;
  hydrated: boolean;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setExpanded: (expanded: boolean) => void;
  setPanelWidth: (width: number) => void;
  commitPanelWidth: (width: number) => void;
  setPermission: (permission: AgentPermissionMode) => void;
  setSelectedModel: (modelId: string) => void;
  updateThreadMessages: (threadId: string, updater: (messages: AgentMessage[]) => AgentMessage[]) => void;
  clearThread: () => void;
  createThread: () => void;
  switchThread: (threadId: string) => void;
  closeThread: (threadId: string) => void;
}

/**
 * Owns the agent rail's persisted session state (open/expanded/width,
 * permission, model) and the thread list, plus session-storage sync and
 * thread CRUD (create / switch / close / clear).
 */
export function useAgentSession({
  currentTenantId,
  cancelInflight,
}: UseAgentSessionParams): UseAgentSessionResult {
  const [open, setOpenState] = useState(false);
  const [expanded, setExpandedState] = useState(false);
  const [panelWidth, setPanelWidthState] = useState(AGENT_RAIL_WIDTH_DEFAULT);
  const [permission, setPermissionState] = useState<AgentPermissionMode>("confirm");
  const [selectedModel, setSelectedModelState] = useState("auto");
  const initialThreadsRef = useRef(initialThreadState());
  const [threads, setThreads] = useState<AgentThread[]>(initialThreadsRef.current.threads);
  const [activeThreadId, setActiveThreadId] = useState(initialThreadsRef.current.activeThreadId);
  const [hydrated, setHydrated] = useState(false);
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  useEffect(() => {
    cancelInflight();
    const session = loadAgentSession(currentTenantId);
    setOpenState(session.open);
    setExpandedState(session.expanded);
    setPanelWidthState(resolveAgentRailWidth(session));
    setPermissionState(session.permission);
    setSelectedModelState(session.selectedModel);
    setThreads(session.threads);
    setActiveThreadId(session.activeThreadId);
    setHydrated(true);
  }, [currentTenantId, cancelInflight]);

  useEffect(() => {
    const root = document.documentElement;
    if (open) {
      root.style.setProperty(AGENT_RAIL_WIDTH_CSS_VAR, `${panelWidth}px`);
    } else {
      root.style.removeProperty(AGENT_RAIL_WIDTH_CSS_VAR);
    }
    return () => {
      root.style.removeProperty(AGENT_RAIL_WIDTH_CSS_VAR);
    };
  }, [open, panelWidth]);

  const persist = useCallback(
    (patch: Parameters<typeof saveAgentSession>[1]) => {
      if (!hydrated) return saveAgentSession(currentTenantId, patch);
      saveAgentSession(currentTenantId, {
        open,
        expanded,
        panelWidth,
        permission,
        selectedModel,
        threads,
        activeThreadId,
        ...patch,
      });
    },
    [
      hydrated,
      currentTenantId,
      open,
      expanded,
      panelWidth,
      permission,
      selectedModel,
      threads,
      activeThreadId,
    ]
  );

  const updateThreadMessages = useCallback(
    (threadId: string, updater: (messages: AgentMessage[]) => AgentMessage[]) => {
      setThreads((prev) => {
        const next = prev.map((thread) => {
          if (thread.id !== threadId) return thread;
          const messages = updater(thread.messages);
          return {
            ...thread,
            messages,
            title: resolveThreadTitle(messages, thread.title),
            updatedAt: new Date().toISOString(),
          };
        });
        persist({ threads: next });
        return next;
      });
    },
    [persist]
  );

  const setOpen = useCallback(
    (value: boolean) => {
      setOpenState(value);
      persist({ open: value });
    },
    [persist]
  );

  const toggleOpen = useCallback(() => {
    setOpen(!open);
  }, [open, setOpen]);

  const setExpanded = useCallback(
    (value: boolean) => {
      const width = value ? AGENT_RAIL_WIDTH_EXPANDED : AGENT_RAIL_WIDTH_DEFAULT;
      setExpandedState(value);
      setPanelWidthState(width);
      persist({ expanded: value, panelWidth: width });
    },
    [persist]
  );

  const setPanelWidth = useCallback((value: number) => {
    setPanelWidthState(clampAgentRailWidth(value));
  }, []);

  const commitPanelWidth = useCallback(
    (value: number) => {
      const width = clampAgentRailWidth(value);
      setPanelWidthState(width);
      persist({ panelWidth: width });
    },
    [persist]
  );

  const setPermission = useCallback(
    (value: AgentPermissionMode) => {
      setPermissionState(value);
      persist({ permission: value });
    },
    [persist]
  );

  const setSelectedModel = useCallback(
    (value: string) => {
      setSelectedModelState(value);
      persist({ selectedModel: value });
    },
    [persist]
  );

  const clearThread = useCallback(() => {
    updateThreadMessages(activeThreadIdRef.current, () => []);
  }, [updateThreadMessages]);

  const createThread = useCallback(() => {
    cancelInflight();
    const thread = createAgentThread();
    setThreads((prev) => {
      const next = [...prev, thread];
      persist({ threads: next, activeThreadId: thread.id });
      return next;
    });
    setActiveThreadId(thread.id);
  }, [cancelInflight, persist]);

  const switchThread = useCallback(
    (threadId: string) => {
      if (threadId === activeThreadIdRef.current) return;
      cancelInflight();
      setActiveThreadId(threadId);
      persist({ activeThreadId: threadId });
    },
    [cancelInflight, persist]
  );

  const closeThread = useCallback(
    (threadId: string) => {
      cancelInflight();
      setThreads((prev) => {
        if (prev.length === 1) {
          const cleared = prev.map((thread) =>
            thread.id === threadId
              ? {
                  ...thread,
                  messages: [],
                  title: "New chat",
                  updatedAt: new Date().toISOString(),
                }
              : thread
          );
          persist({ threads: cleared });
          return cleared;
        }

        const index = prev.findIndex((thread) => thread.id === threadId);
        const next = prev.filter((thread) => thread.id !== threadId);
        let nextActive = activeThreadIdRef.current;
        if (threadId === nextActive) {
          const neighbor = next[Math.min(index, next.length - 1)];
          nextActive = neighbor?.id ?? next[0].id;
          setActiveThreadId(nextActive);
        }
        persist({ threads: next, activeThreadId: nextActive });
        return next;
      });
    },
    [cancelInflight, persist]
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        toggleOpen();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleOpen]);

  return {
    open,
    expanded,
    panelWidth,
    permission,
    selectedModel,
    threads,
    activeThreadId,
    activeThreadIdRef,
    hydrated,
    setOpen,
    toggleOpen,
    setExpanded,
    setPanelWidth,
    commitPanelWidth,
    setPermission,
    setSelectedModel,
    updateThreadMessages,
    clearThread,
    createThread,
    switchThread,
    closeThread,
  };
}
