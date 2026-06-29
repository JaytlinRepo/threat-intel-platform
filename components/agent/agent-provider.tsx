"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { buildAgentPageContext } from "@/lib/agent/context";
import { filterIndicatorRelatedVulnerabilities } from "@/lib/vulnerabilities/grounding";
import { executeAgentAction } from "@/lib/agent/execute-action";
import { buildAgentReply } from "@/lib/agent/respond";
import { loadAgentSession, saveAgentSession, createAgentThread, deriveThreadTitle } from "@/lib/agent/storage";
import {
  AGENT_RAIL_WIDTH_DEFAULT,
  AGENT_RAIL_WIDTH_EXPANDED,
  clampAgentRailWidth,
  resolveAgentRailWidth,
} from "@/lib/agent/rail-width";
import { AGENT_RAIL_WIDTH_CSS_VAR } from "@/lib/agent/rail-layout";
import type {
  AgentChatMode,
  AgentMessage,
  AgentPageContext,
  AgentPermissionMode,
  AgentThinkingState,
  AgentThread,
} from "@/lib/agent/types";
import { buildThinkingSteps, THINKING_STEP_MS } from "@/lib/agent/thinking";
import { createCaseFromTemplate } from "@/lib/agent/case-workflow";
import { createIndicatorReportRecord } from "@/lib/agent/report-workflow";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import type { CaseTemplateKind } from "@/lib/types";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { parseIndicatorTab } from "@/lib/indicator-detail-tabs";
import { useStore } from "@/lib/store";

function newMessageId(): string {
  return `msg_${Math.random().toString(36).slice(2, 10)}`;
}

interface AgentContextValue {
  open: boolean;
  expanded: boolean;
  panelWidth: number;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
  messages: AgentMessage[];
  context: AgentPageContext;
  busy: boolean;
  thinking: AgentThinkingState | null;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setExpanded: (expanded: boolean) => void;
  setPanelWidth: (width: number) => void;
  commitPanelWidth: (width: number) => void;
  setMode: (mode: AgentChatMode) => void;
  setPermission: (permission: AgentPermissionMode) => void;
  setSelectedModel: (modelId: string) => void;
  sendMessage: (text: string) => void;
  approveAction: (messageId: string, actionId: string) => void;
  rejectAction: (messageId: string, actionId: string) => void;
  clearThread: () => void;
  createThread: () => void;
  switchThread: (threadId: string) => void;
  closeThread: (threadId: string) => void;
}

function initialThreadState(): { threads: AgentThread[]; activeThreadId: string } {
  const thread = createAgentThread();
  return { threads: [thread], activeThreadId: thread.id };
}

const AgentContext = createContext<AgentContextValue | null>(null);

export function AgentProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { open: openEntity, openIndicator, stack } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const allVulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const cases = useStore((s) => s.cases);
  const vulnerabilities = useMemo(
    () => filterIndicatorRelatedVulnerabilities(allVulnerabilities, indicatorCveLinks),
    [allVulnerabilities, indicatorCveLinks]
  );
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const addCase = useStore((s) => s.addCase);
  const appendAudit = useStore((s) => s.appendAudit);
  const addIndicatorReport = useStore((s) => s.addIndicatorReport);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);
  const [open, setOpenState] = useState(false);
  const [expanded, setExpandedState] = useState(false);
  const [panelWidth, setPanelWidthState] = useState(AGENT_RAIL_WIDTH_DEFAULT);
  const [mode, setModeState] = useState<AgentChatMode>("ask");
  const [permission, setPermissionState] = useState<AgentPermissionMode>("confirm");
  const [selectedModel, setSelectedModelState] = useState("auto");
  const initialThreadsRef = useRef(initialThreadState());
  const [threads, setThreads] = useState<AgentThread[]>(initialThreadsRef.current.threads);
  const [activeThreadId, setActiveThreadId] = useState(initialThreadsRef.current.activeThreadId);
  const [inflight, setInflight] = useState<{
    threadId: string;
    thinking: AgentThinkingState | null;
  } | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const thinkingTimerRef = useRef<number | null>(null);
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  const messages = useMemo(() => {
    return threads.find((thread) => thread.id === activeThreadId)?.messages ?? [];
  }, [threads, activeThreadId]);

  const busy = inflight?.threadId === activeThreadId;
  const thinking =
    inflight?.threadId === activeThreadId ? inflight.thinking : null;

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
    setInflight(null);
  }, []);

  useEffect(() => {
    cancelInflight();
    const session = loadAgentSession(currentTenantId);
    setOpenState(session.open);
    setExpandedState(session.expanded);
    setPanelWidthState(resolveAgentRailWidth(session));
    setModeState(session.mode);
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
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
      }),
    [pathname, searchParams, overlayStack, indicators, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions]
  );

  const persist = useCallback(
    (patch: Parameters<typeof saveAgentSession>[1]) => {
      if (!hydrated) return saveAgentSession(currentTenantId, patch);
      saveAgentSession(currentTenantId, {
        open,
        expanded,
        panelWidth,
        mode,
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
      mode,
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
            title: deriveThreadTitle(messages),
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
    async (action: NonNullable<AgentMessage["proposedActions"]>[number]) => {
      const state = useStore.getState();
      const user = state.users.find((u) => u.id === state.currentUserId);

      return executeAgentAction(action, {
        navigate: (href) => router.push(href),
        openEntity: (kind, id, options) => {
          if (kind === "indicator") {
            const tab = options?.tab ? parseIndicatorTab(options.tab) ?? undefined : undefined;
            openIndicator(id, tab ? { tab } : undefined);
            return;
          }
          openEntity(kind, id);
        },
        runWorkbenchSearch: (query, tab = "/workbench/indicators") => {
          const sp = new URLSearchParams();
          sp.set("q", query);
          router.push(`${tab}?${sp.toString()}`);
        },
        createCase: (templateKind: CaseTemplateKind, indicatorIds?: string[]) => {
          if (!user) return null;
          const newCase = createCaseFromTemplate({
            templateKind,
            currentUserId: state.currentUserId,
            indicatorIds,
          });
          addCase(newCase);
          appendAudit({
            actorId: state.currentUserId,
            actorKind: "user",
            action: "case.create",
            resourceKind: "case",
            resourceId: newCase.id,
            justification: `template:${templateKind}`,
          });
          router.push(`/workbench/cases/${newCase.id}`);
          return newCase.id;
        },
        generateIndicatorReport: (indicatorId) => {
          if (!user) return { ok: false, message: "Not signed in." };
          const draft = createIndicatorReportRecord({
            indicatorId,
            actorId: state.currentUserId,
            actorName: user.fullName,
            state: {
              indicators: state.indicators,
              evidence: state.evidence,
              sources: state.sources,
              threatGroups: state.threatGroups,
              campaigns: state.campaigns,
              cases: state.cases,
              clusterDefinitions: state.clusterDefinitions,
              intelligenceRequirements: state.intelligenceRequirements,
              workspaceObservations: state.workspaceObservations,
              integrations: state.integrations,
              workspaceId: user.workspaceId,
            },
          });
          if (!draft) return { ok: false, message: "Indicator not found." };
          addIndicatorReport(draft);
          appendAudit({
            actorId: state.currentUserId,
            actorKind: "user",
            action: "indicator.read",
            resourceKind: "indicator",
            resourceId: indicatorId,
            justification: "Generated single-indicator report (agent)",
          });
          openIndicator(indicatorId, { tab: "reports" });
          return { ok: true, message: `Report ready for ${indicatorId}.` };
        },
        enrichIndicator: async (indicatorId) => {
          const indicator = state.indicators.find((i) => i.id === indicatorId);
          if (!indicator || !user) {
            return { ok: false, message: "Indicator or user not found." };
          }
          try {
            const result = await enrichIndicatorAction({
              role: user.role,
              actorId: user.id,
              canRead: user.canRead,
              canEdit: user.canEdit,
              canSubmitIndicators: user.canSubmitIndicators,
              indicatorId: indicator.id,
              indicatorType: indicator.type,
              indicatorValue: indicator.value,
              mode: "manual",
              lastManualEnrichmentAt: indicator.lastManualEnrichmentAt,
            });
            applyIndicatorEnrichment(indicator.id, result, {
              manual: true,
              lastManualEnrichmentAt: result.lastManualEnrichmentAt,
            });
            openIndicator(indicator.id);
            return { ok: true, message: `Enrichment refreshed for ${indicator.value}.` };
          } catch (err) {
            const message = err instanceof Error ? err.message : "Enrichment failed.";
            return { ok: false, message };
          }
        },
      });
    },
    [router, openEntity, openIndicator, addCase, appendAudit, addIndicatorReport, applyIndicatorEnrichment]
  );

  const applyActionOutcome = useCallback(
    (messageId: string, actionId: string, status: "approved" | "rejected" | "executed" | "failed") => {
      updateThreadMessages(activeThreadIdRef.current, (prev) =>
        prev.map((message) => {
          if (message.id !== messageId || !message.proposedActions) return message;
          return {
            ...message,
            proposedActions: message.proposedActions.map((action) =>
              action.id === actionId ? { ...action, status } : action
            ),
          };
        })
      );
    },
    [updateThreadMessages]
  );

  const approveAction = useCallback(
    async (messageId: string, actionId: string) => {
      const threadId = activeThreadIdRef.current;
      const thread = threads.find((entry) => entry.id === threadId);
      const message = thread?.messages.find((entry) => entry.id === messageId);
      const action = message?.proposedActions?.find((entry) => entry.id === actionId);
      if (!action) return;
      applyActionOutcome(messageId, actionId, "approved");
      const result = await runAction(action);
      applyActionOutcome(messageId, actionId, result.ok ? "executed" : "failed");
      if (!result.ok) {
        const systemMessage: AgentMessage = {
          id: newMessageId(),
          role: "system",
          content: result.message,
          mode: "agent",
          at: new Date().toISOString(),
        };
        updateThreadMessages(threadId, (prev) => [...prev, systemMessage]);
      }
    },
    [threads, applyActionOutcome, runAction, updateThreadMessages]
  );

  const rejectAction = useCallback(
    (messageId: string, actionId: string) => {
      applyActionOutcome(messageId, actionId, "rejected");
    },
    [applyActionOutcome]
  );

  const deliverReply = useCallback(
    (trimmed: string, threadId: string) => {
      const thread = threads.find((t) => t.id === threadId);
      const reply = buildAgentReply({
        question: trimmed,
        mode,
        context,
        indicators,
        messages: thread?.messages ?? [],
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
      });
      const assistantMessage: AgentMessage = {
        id: newMessageId(),
        role: "assistant",
        content: reply.content,
        mode,
        at: new Date().toISOString(),
        proposedActions: reply.proposedActions,
      };

      updateThreadMessages(threadId, (prev) => [...prev, assistantMessage]);

      if (mode === "agent" && permission === "auto" && reply.proposedActions?.length) {
        void (async () => {
          const failures: string[] = [];
          for (const action of reply.proposedActions!) {
            const result = await runAction(action);
            if (!result.ok) failures.push(result.message);
          }
          if (failures.length === 0) return;
          updateThreadMessages(threadId, (prev) =>
            prev.map((message) => {
              if (message.id !== assistantMessage.id) return message;
              const errorBlock = failures.join("\n");
              return {
                ...message,
                content: message.content
                  ? `${message.content}\n\n${errorBlock}`
                  : errorBlock,
                proposedActions: undefined,
              };
            })
          );
        })();
      }

      setInflight((current) => (current?.threadId === threadId ? null : current));
    },
    [mode, context, indicators, threads, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions, permission, updateThreadMessages, runAction]
  );

  const sendMessage = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      const threadId = activeThreadIdRef.current;
      if (!trimmed || inflight?.threadId === threadId) return;

      cancelInflight();

      const userMessage: AgentMessage = {
        id: newMessageId(),
        role: "user",
        content: trimmed,
        mode,
        at: new Date().toISOString(),
      };

      updateThreadMessages(threadId, (prev) => [...prev, userMessage]);

      const steps = buildThinkingSteps({
        question: trimmed,
        mode,
        context,
        indicators,
      });

      setInflight({ threadId, thinking: { steps, activeIndex: 0 } });

      let activeIndex = 0;
      const tick = () => {
        activeIndex += 1;
        setInflight((current) =>
          current?.threadId === threadId
            ? { threadId, thinking: { steps, activeIndex } }
            : current
        );

        if (activeIndex < steps.length) {
          thinkingTimerRef.current = window.setTimeout(tick, THINKING_STEP_MS);
          return;
        }

        thinkingTimerRef.current = window.setTimeout(() => {
          deliverReply(trimmed, threadId);
          thinkingTimerRef.current = null;
        }, 160);
      };

      thinkingTimerRef.current = window.setTimeout(tick, THINKING_STEP_MS);
    },
    [inflight, mode, context, indicators, cancelInflight, updateThreadMessages, deliverReply]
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

  const value = useMemo(
    () => ({
      open,
      expanded,
      panelWidth,
      mode,
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setMode,
      setPermission,
      setSelectedModel,
      sendMessage,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
    }),
    [
      open,
      expanded,
      panelWidth,
      mode,
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setMode,
      setPermission,
      setSelectedModel,
      sendMessage,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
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
