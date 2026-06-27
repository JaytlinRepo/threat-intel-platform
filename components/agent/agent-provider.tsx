"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { buildAgentPageContext } from "@/lib/agent/context";
import { executeAgentAction } from "@/lib/agent/execute-action";
import { buildAgentReply } from "@/lib/agent/respond";
import { loadAgentSession, saveAgentSession } from "@/lib/agent/storage";
import type {
  AgentChatMode,
  AgentMessage,
  AgentPageContext,
  AgentPermissionMode,
} from "@/lib/agent/types";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { useStore } from "@/lib/store";

function newMessageId(): string {
  return `msg_${Math.random().toString(36).slice(2, 10)}`;
}

interface AgentContextValue {
  open: boolean;
  expanded: boolean;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  messages: AgentMessage[];
  context: AgentPageContext;
  busy: boolean;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setExpanded: (expanded: boolean) => void;
  setMode: (mode: AgentChatMode) => void;
  setPermission: (permission: AgentPermissionMode) => void;
  setSelectedModel: (modelId: string) => void;
  sendMessage: (text: string) => void;
  approveAction: (messageId: string, actionId: string) => void;
  rejectAction: (messageId: string, actionId: string) => void;
  clearThread: () => void;
}

const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { open: openEntity, openIndicator, stack } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const [open, setOpenState] = useState(false);
  const [expanded, setExpandedState] = useState(false);
  const [mode, setModeState] = useState<AgentChatMode>("ask");
  const [permission, setPermissionState] = useState<AgentPermissionMode>("confirm");
  const [selectedModel, setSelectedModelState] = useState("auto");
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const session = loadAgentSession();
    setOpenState(session.open);
    setExpandedState(session.expanded);
    setModeState(session.mode);
    setPermissionState(session.permission);
    setSelectedModelState(session.selectedModel);
    setMessages(session.messages);
    setHydrated(true);
  }, []);

  const overlayStack = useMemo(
    () => stack.map((entry) => ({ kind: entry.kind, id: entry.id })),
    [stack]
  );

  const context = useMemo(
    () =>
      buildAgentPageContext({
        pathname,
        searchParams: new URLSearchParams(searchParams.toString()),
        overlayStack,
      }),
    [pathname, searchParams, overlayStack]
  );

  const persist = useCallback(
    (patch: Parameters<typeof saveAgentSession>[0]) => {
      if (!hydrated) return saveAgentSession(patch);
      saveAgentSession({
        open,
        expanded,
        mode,
        permission,
        selectedModel,
        messages,
        ...patch,
      });
    },
    [hydrated, open, expanded, mode, permission, selectedModel, messages]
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
      setExpandedState(value);
      persist({ expanded: value });
    },
    [persist]
  );

  const setMode = useCallback(
    (value: AgentChatMode) => {
      setModeState(value);
      persist({ mode: value });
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

  const runAction = useCallback(
    (action: NonNullable<AgentMessage["proposedActions"]>[number]) => {
      return executeAgentAction(action, {
        navigate: (href) => router.push(href),
        openEntity: (kind, id) => openEntity(kind, id),
        runWorkbenchSearch: (query, tab = "/workbench/indicators") => {
          const sp = new URLSearchParams();
          sp.set("q", query);
          router.push(`${tab}?${sp.toString()}`);
        },
        onGenerateReport: (indicatorId) => openIndicator(indicatorId),
      });
    },
    [router, openEntity, openIndicator]
  );

  const applyActionOutcome = useCallback(
    (messageId: string, actionId: string, status: "approved" | "rejected" | "executed" | "failed") => {
      setMessages((prev) => {
        const next = prev.map((message) => {
          if (message.id !== messageId || !message.proposedActions) return message;
          return {
            ...message,
            proposedActions: message.proposedActions.map((action) =>
              action.id === actionId ? { ...action, status } : action
            ),
          };
        });
        persist({ messages: next });
        return next;
      });
    },
    [persist]
  );

  const approveAction = useCallback(
    (messageId: string, actionId: string) => {
      const message = messages.find((m) => m.id === messageId);
      const action = message?.proposedActions?.find((a) => a.id === actionId);
      if (!action) return;
      applyActionOutcome(messageId, actionId, "approved");
      const result = runAction(action);
      applyActionOutcome(messageId, actionId, result.ok ? "executed" : "failed");
      const systemMessage: AgentMessage = {
        id: newMessageId(),
        role: "system",
        content: result.message,
        mode: "agent",
        at: new Date().toISOString(),
      };
      setMessages((prev) => {
        const next = [...prev, systemMessage];
        persist({ messages: next });
        return next;
      });
    },
    [messages, applyActionOutcome, runAction, persist]
  );

  const rejectAction = useCallback(
    (messageId: string, actionId: string) => {
      applyActionOutcome(messageId, actionId, "rejected");
    },
    [applyActionOutcome]
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy) return;

      const userMessage: AgentMessage = {
        id: newMessageId(),
        role: "user",
        content: trimmed,
        mode,
        at: new Date().toISOString(),
      };

      setBusy(true);
      setMessages((prev) => {
        const next = [...prev, userMessage];
        persist({ messages: next });
        return next;
      });

      window.setTimeout(() => {
        const reply = buildAgentReply({ question: trimmed, mode, context, indicators });
        const assistantMessage: AgentMessage = {
          id: newMessageId(),
          role: "assistant",
          content: reply.content,
          mode,
          at: new Date().toISOString(),
          toolSteps: reply.toolSteps,
          proposedActions: reply.proposedActions,
        };

        setMessages((prev) => {
          const next = [...prev, assistantMessage];
          persist({ messages: next });
          return next;
        });

        if (mode === "agent" && permission === "auto" && reply.proposedActions?.length) {
          for (const action of reply.proposedActions) {
            const result = runAction(action);
            const systemMessage: AgentMessage = {
              id: newMessageId(),
              role: "system",
              content: `${action.label}: ${result.message}`,
              mode: "agent",
              at: new Date().toISOString(),
            };
            setMessages((prev) => {
              const updated = prev.map((message) => {
                if (message.id !== assistantMessage.id || !message.proposedActions) return message;
                return {
                  ...message,
                  proposedActions: message.proposedActions.map((a) =>
                    a.id === action.id
                      ? { ...a, status: result.ok ? ("executed" as const) : ("failed" as const) }
                      : a
                  ),
                };
              });
              const next = [...updated, systemMessage];
              persist({ messages: next });
              return next;
            });
          }
        }

        setBusy(false);
      }, 450);
    },
    [busy, mode, context, permission, persist, runAction, indicators]
  );

  const clearThread = useCallback(() => {
    setMessages([]);
    persist({ messages: [] });
  }, [persist]);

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

  const value = useMemo(
    () => ({
      open,
      expanded,
      mode,
      permission,
      selectedModel,
      messages,
      context,
      busy,
      setOpen,
      toggleOpen,
      setExpanded,
      setMode,
      setPermission,
      setSelectedModel,
      sendMessage,
      approveAction,
      rejectAction,
      clearThread,
    }),
    [
      open,
      expanded,
      mode,
      permission,
      selectedModel,
      messages,
      context,
      busy,
      setOpen,
      toggleOpen,
      setExpanded,
      setMode,
      setPermission,
      setSelectedModel,
      sendMessage,
      approveAction,
      rejectAction,
      clearThread,
    ]
  );

  return <AgentContext.Provider value={value}>{children}</AgentContext.Provider>;
}

export function useAgent(): AgentContextValue {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgent must be used within AgentProvider");
  return ctx;
}

export function useAgentOptional(): AgentContextValue | null {
  return useContext(AgentContext);
}
