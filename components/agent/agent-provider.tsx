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
import { buildAgentContextSuggestions } from "@/lib/agent/context-suggestions";
import type { AgentContextSuggestion } from "@/lib/agent/context-suggestions";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import type { LookupAgentExecutor } from "@/lib/agent/lookup-executor";
import { loadAgentSession, saveAgentSession, createAgentThread, resolveThreadTitle } from "@/lib/agent/storage";
import {
  AGENT_RAIL_WIDTH_DEFAULT,
  AGENT_RAIL_WIDTH_EXPANDED,
  clampAgentRailWidth,
  resolveAgentRailWidth,
} from "@/lib/agent/rail-width";
import { AGENT_RAIL_WIDTH_CSS_VAR } from "@/lib/agent/rail-layout";
import { workbenchCaseHref } from "@/lib/workbench-tabs";
import type {
  AgentMessage,
  AgentPageContext,
  AgentPermissionMode,
  AgentThinkingState,
  AgentThread,
} from "@/lib/agent/types";
import { buildThinkingSteps } from "@/lib/agent/thinking";
import { isAgentAbort, raceAbort } from "@/lib/agent/abort";
import { createCaseFromTemplate } from "@/lib/agent/case-workflow";
import { createIndicatorReportRecord } from "@/lib/agent/report-workflow";
import { useDesktopResearchContext } from "@/lib/desktop/use-desktop-research-context";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import { agentWebSearchAction } from "@/lib/agent/web-search-actions";
import { enrichLookupAgentDeliverReply, webSearchFollowUpContent } from "@/lib/agent/lookup-deliver";
import { enrichPlatformAgentDeliverReply } from "@/lib/agent/platform-deliver";
import { agentSynthesizeResearchAction } from "@/lib/agent/research-synthesize-actions";
import { agentPlanToolsAction } from "@/lib/agent/plan-tools-actions";
import { agentAnalyzeAttachmentsAction } from "@/lib/agent/attachment-actions";
import { agentAnalyzeArticleAction } from "@/lib/agent/article-actions";
import { agentRunMcpToolAction } from "@/lib/agent/mcp-tool-actions";
import { ideListMcpServersAction } from "@/lib/ide/mcp-actions";
import { ideResolveMatchedSkillAction } from "@/lib/ide/skill-actions";
import { buildMcpPlannerCallId, type LoopMcpTool } from "@/lib/agent/loop/llm-tool-loop";
import { detectArticleLinkRequest, articleUrlHost } from "@/lib/agent/article-link";
import { proposedActionsFromExtractedIocs } from "@/lib/agent/extracted-ioc-actions";
import {
  attachmentToMeta,
  sortExtractedIocs,
  type AgentAttachment,
} from "@/lib/agent/attachments";
import { agentSynthesizeWebArticleAction } from "@/lib/agent/web-article-synthesize-actions";
import { buildThreadFocus } from "@/lib/agent/session-memory";
import { isLookupAutoWebSearchQuestion } from "@/lib/agent/lookup-indicator-analysis";
import { ideBeginAgentMessageAction } from "@/lib/ide/actions";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { isLookupPath } from "@/lib/lookup-product";
import { userFacingError } from "@/lib/user-facing-errors";
import type { CaseTemplateKind } from "@/lib/types";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { parseIndicatorTab } from "@/lib/indicator-detail-tabs";
import { useStore, useSourcesMap } from "@/lib/store";

function newMessageId(): string {
  return `msg_${Math.random().toString(36).slice(2, 10)}`;
}

interface AgentContextValue {
  open: boolean;
  expanded: boolean;
  panelWidth: number;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
  messages: AgentMessage[];
  context: AgentPageContext;
  contextSuggestions: AgentContextSuggestion[];
  lookupResearch: AgentLookupResearchContext | null;
  busy: boolean;
  thinking: AgentThinkingState | null;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setExpanded: (expanded: boolean) => void;
  setPanelWidth: (width: number) => void;
  commitPanelWidth: (width: number) => void;
  setPermission: (permission: AgentPermissionMode) => void;
  setSelectedModel: (modelId: string) => void;
  sendMessage: (text: string, attachments?: AgentAttachment[]) => void;
  /** Cancel the in-flight agent turn — discards the pending reply and re-enables
   *  the composer (the user submitted, then changed their mind). */
  stopAgent: () => void;
  approveAction: (messageId: string, actionId: string) => void;
  rejectAction: (messageId: string, actionId: string) => void;
  clearThread: () => void;
  createThread: () => void;
  switchThread: (threadId: string) => void;
  closeThread: (threadId: string) => void;
  registerLookupResearch: (research: AgentLookupResearchContext | null) => void;
  registerLookupExecutor: (executor: LookupAgentExecutor | null) => void;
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
  // Prefer the query string over URLSearchParams object identity — a new
  // ReadonlyURLSearchParams each render rebuilds context and thrash-renders
  // Radix asChild consumers (composeRefs max update depth).
  const searchKey = searchParams.toString();
  const lookup = useIdeLookup();
  const refreshUsage = lookup?.refreshUsage;
  const { open: openEntity, openIndicator, stack } = useEntityOverlay();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sourcesById = useSourcesMap();
  const allVulnerabilities = useStore((s) => s.vulnerabilities);
  const indicatorCveLinks = useStore((s) => s.indicatorCveLinks ?? []);
  const cases = useStore((s) => s.cases);
  const vulnerabilities = useMemo(
    () => filterIndicatorRelatedVulnerabilities(allVulnerabilities, indicatorCveLinks),
    [allVulnerabilities, indicatorCveLinks]
  );
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const dispositions = useStore((s) => s.dispositions);
  const integrations = useStore((s) => s.integrations);
  const integrationSyncEvents = useStore((s) => s.integrationSyncEvents);
  const intelligenceRequirements = useStore((s) => s.intelligenceRequirements);
  const watchlists = useStore((s) => s.watchlists);
  const currentTenantId = useStore((s) => s.currentTenantId);
  const addCase = useStore((s) => s.addCase);
  const appendAudit = useStore((s) => s.appendAudit);
  const addIndicatorReport = useStore((s) => s.addIndicatorReport);
  const applyIndicatorEnrichment = useStore((s) => s.applyIndicatorEnrichment);
  const [open, setOpenState] = useState(false);
  const [expanded, setExpandedState] = useState(false);
  const [panelWidth, setPanelWidthState] = useState(AGENT_RAIL_WIDTH_DEFAULT);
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
  /** Aborts the in-flight turn's remaining server-action steps (web search /
   *  LLM synthesis) so cancelling doesn't burn compute on a discarded reply. */
  const inflightAbortRef = useRef<AbortController | null>(null);
  const lookupExecutorRef = useRef<LookupAgentExecutor | null>(null);
  const [lookupResearch, setLookupResearch] = useState<AgentLookupResearchContext | null>(null);
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;
  const mcpToolsRef = useRef<LoopMcpTool[]>([]);
  const mcpLoadedRef = useRef(false);
  const desktopResearch = useDesktopResearchContext();

  // Load the Lookup user's enabled MCP tools on demand (cached), so the research
  // loop always has them before it plans — a mount effect races the first send.
  const ensureMcpToolsLoaded = useCallback(async () => {
    if (mcpLoadedRef.current || !isLookupPath(pathname)) return;
    try {
      const servers = await ideListMcpServersAction();
      mcpToolsRef.current = servers
        .filter((s) => s.enabled)
        .flatMap((s) =>
          s.tools.map((t) => ({
            callId: buildMcpPlannerCallId(s.id, t.name),
            serverId: s.id,
            serverName: s.name,
            toolName: t.name,
            description: t.description,
          }))
        );
      mcpLoadedRef.current = true;
    } catch {
      // leave unloaded so a later message retries
    }
  }, [pathname]);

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
    // Abort the turn's remaining server-action steps (skips the LLM synthesis
    // if it hasn't fired yet) and stop the client waiting on any in-flight call.
    inflightAbortRef.current?.abort();
    inflightAbortRef.current = null;
    setInflight(null);
  }, []);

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

  const overlayStack = useMemo(
    () => stack.map((entry) => ({ kind: entry.kind, id: entry.id })),
    [stack]
  );

  const context = useMemo(
    () =>
      buildAgentPageContext({
        pathname,
        searchParams: new URLSearchParams(searchKey),
        overlayStack,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
        desktopResearchMaterial: desktopResearch.agentMaterial,
      }),
    [
      pathname,
      searchKey,
      overlayStack,
      indicators,
      vulnerabilities,
      indicatorCveLinks,
      cases,
      threatGroups,
      clusterDefinitions,
      desktopResearch.agentMaterial,
    ]
  );

  const lastAssistantMessage = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message?.role === "assistant" && message.content.trim()) {
        return message.content;
      }
    }
    return null;
  }, [messages]);

  const contextSuggestions = useMemo(
    () =>
      buildAgentContextSuggestions({
        context,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
        indicators,
        threatGroups,
        lookupResearch,
        lastAssistantMessage,
      }),
    [context, indicators, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions, lookupResearch, lastAssistantMessage]
  );

  const registerLookupResearch = useCallback((research: AgentLookupResearchContext | null) => {
    setLookupResearch((previous) => {
      if (previous === research) return previous;
      if (!previous && !research) return previous;
      const prevId = previous?.activeSession?.sessionId ?? null;
      const nextId = research?.activeSession?.sessionId ?? null;
      const prevHistory = previous?.recentHistory.map((row) => row.sessionId).join(",") ?? "";
      const nextHistory = research?.recentHistory.map((row) => row.sessionId).join(",") ?? "";
      const prevEnrich = previous?.activeSession?.hasEnrichment ?? false;
      const nextEnrich = research?.activeSession?.hasEnrichment ?? false;
      const prevTab = previous?.activeTabKind ?? null;
      const nextTab = research?.activeTabKind ?? null;
      // Reference tabs (CVE / malware dossier) carry activeTabKind=null and differ
      // only in activeReference / activeMalware — include them or switching between
      // two reference tabs is dropped and the agent keeps stale context.
      const refSig = (r: AgentLookupResearchContext | null) =>
        r?.activeReference ? `${r.activeReference.kind}:${r.activeReference.label}` : null;
      const malSig = (r: AgentLookupResearchContext | null) =>
        r?.activeMalware ? `${r.activeMalware.printable}:${r.activeMalware.iocs.length}` : null;
      if (
        prevId === nextId &&
        prevHistory === nextHistory &&
        prevEnrich === nextEnrich &&
        prevTab === nextTab &&
        refSig(previous) === refSig(research) &&
        malSig(previous) === malSig(research) &&
        Boolean(previous) === Boolean(research)
      ) {
        return previous;
      }
      return research;
    });
  }, []);

  const registerLookupExecutor = useCallback((executor: LookupAgentExecutor | null) => {
    lookupExecutorRef.current = executor;
  }, []);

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
          router.push(workbenchCaseHref(newCase.id));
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
            const message = userFacingError(err, "agent");
            return { ok: false, message };
          }
        },
        lookupRefresh: async (sessionId) => {
          const executor = lookupExecutorRef.current;
          if (!executor) {
            return { ok: false, message: "Lookup actions are not available here." };
          }
          try {
            await executor.refreshSession(sessionId);
            return { ok: true, message: "Lookup enrichment refreshed." };
          } catch (err) {
            return { ok: false, message: userFacingError(err, "agent") };
          }
        },
        lookupOpenSession: async (sessionId) => {
          const executor = lookupExecutorRef.current;
          if (!executor) {
            return { ok: false, message: "Lookup actions are not available here." };
          }
          try {
            await executor.openSession(sessionId);
            return { ok: true, message: "Lookup session opened." };
          } catch (err) {
            return { ok: false, message: userFacingError(err, "agent") };
          }
        },
        lookupRun: async (value) => {
          const executor = lookupExecutorRef.current;
          if (!executor) {
            return { ok: false, message: "Lookup actions are not available here." };
          }
          try {
            await executor.runLookup(value);
            const count = value.split(",").map((v) => v.trim()).filter(Boolean).length;
            return count > 1
              ? {
                  ok: true,
                  message: `Building a collection from ${count} indicators — it saves under **Collections**.`,
                }
              : { ok: true, message: `Lookup started for ${value}.` };
          } catch (err) {
            return { ok: false, message: userFacingError(err, "agent") };
          }
        },
        lookupCompare: async (left, right) => {
          const executor = lookupExecutorRef.current;
          if (!executor) {
            return { ok: false, message: "Lookup compare is not available here." };
          }
          try {
            await executor.runCompare(left, right);
            return { ok: true, message: `Comparing ${left} and ${right}.` };
          } catch (err) {
            return { ok: false, message: userFacingError(err, "agent") };
          }
        },
        webSearch: async (query) => agentWebSearchAction({ query }),
        browserNavigate: async (url) => {
          const bridge = getDesktopBridge();
          if (!bridge) {
            return {
              ok: false,
              message: "Research browser is only available in Intellescope Desktop.",
            };
          }
          return bridge.navigateResearch(url);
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
        return;
      }
      if (action.kind === "web_search" && (result.message || result.citations?.length)) {
        const followUp = webSearchFollowUpContent(result);
        const citationMessage: AgentMessage = {
          id: newMessageId(),
          role: "assistant",
          content: followUp ?? "Web search completed.",
          mode: "agent",
          at: new Date().toISOString(),
          citations: result.citations,
        };
        updateThreadMessages(threadId, (prev) => [...prev, citationMessage]);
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

  const deliverReply = useCallback(
    async (trimmed: string, threadId: string, signal: AbortSignal) => {
      // Skip firing (and stop waiting on) a server-action step once the user
      // cancels — so the LLM synthesis never runs on a reply we'll discard.
      const guard = <T,>(run: () => Promise<T>): Promise<T> => raceAbort(run, signal);
      try {
        const thread = threads.find((t) => t.id === threadId);
        const reply = buildAgentReply({
        question: trimmed,
        context,
        indicators,
        messages: thread?.messages ?? [],
        lookupResearch,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
        },
      });

      let content = reply.content;
      let toolSteps = reply.toolSteps;
      let citations: AgentMessage["citations"];

      if (context.surface === "analyst_ide") {
        await ensureMcpToolsLoaded();
        const matchedSkill = await ideResolveMatchedSkillAction(trimmed).catch(() => null);
        const enriched = await enrichLookupAgentDeliverReply({
          question: trimmed,
          baseContent: reply.content,
          research: lookupResearch,
          messages: thread?.messages ?? [],
          webSearch: async (query) => {
            reportMilestone(threadId, "searching", query);
            return guard(() => agentWebSearchAction({ query }));
          },
          synthesizeResearch: async (args) => {
            reportMilestone(threadId, "writing");
            return guard(() => agentSynthesizeResearchAction(args));
          },
          synthesizeWebArticles: async (args) => {
            reportMilestone(threadId, "writing");
            return guard(() => agentSynthesizeWebArticleAction(args));
          },
          planTools: async (msgs) => {
            reportMilestone(threadId, "planning");
            return guard(() => agentPlanToolsAction(msgs));
          },
          mcpTools: mcpToolsRef.current,
          runMcpTool: (args) => guard(() => agentRunMcpToolAction(args)),
          newToolStepId: newMessageId,
          skillGuidance: matchedSkill?.guidance,
          skillName: matchedSkill?.skillName,
        });
        content = enriched.content;
        citations = enriched.citations;
        toolSteps = enriched.toolSteps ?? toolSteps;
      } else {
        // Enterprise only — do not run research over navigate/open/workflow actions.
        const skipResearchEnrich =
          (reply.proposedActions?.length ?? 0) > 0 &&
          (reply.proposedActions ?? []).every((action) =>
            [
              "navigate",
              "open_entity",
              "run_search",
              "generate_report",
              "enrich_indicator",
              "create_case",
              "submit_indicator",
              "lookup_open_session",
              "lookup_refresh",
            ].includes(action.kind)
          );
        if (!skipResearchEnrich) {
          const threadFocus = buildThreadFocus(thread?.messages ?? [], indicators, {
            indicators,
            vulnerabilities,
            indicatorCveLinks,
            cases,
            threatGroups,
            clusterDefinitions,
          });
          const enriched = await enrichPlatformAgentDeliverReply({
            question: trimmed,
            baseContent: reply.content,
            researchContext: {
              question: trimmed,
              surface: context.surface,
              pageContext: context,
              lookupSession: lookupResearch?.activeSession,
              tenant: {
                indicators,
                evidence,
                sources: sourcesById,
                cases,
                threatGroups,
                dispositions,
                integrations,
                integrationSyncEvents,
                intelligenceRequirements,
                watchlists,
              },
              threadFocus,
              indicatorIndex: indicators,
            },
            webSearch: async (query) => {
              reportMilestone(threadId, "searching", query);
              return guard(() => agentWebSearchAction({ query }));
            },
            synthesizeResearch: async (args) => {
              reportMilestone(threadId, "writing");
              return guard(() => agentSynthesizeResearchAction(args));
            },
            synthesizeWebArticles: async (args) => {
              reportMilestone(threadId, "writing");
              return guard(() => agentSynthesizeWebArticleAction(args));
            },
            planTools: async (msgs) => {
              reportMilestone(threadId, "planning");
              return guard(() => agentPlanToolsAction(msgs));
            },
            newToolStepId: newMessageId,
          });
          content = enriched.content;
          citations = enriched.citations;
          toolSteps = enriched.toolSteps ?? toolSteps;
        }
      }

      // User cancelled while the reply was being assembled — don't show it.
      if (signal.aborted) return;

      const assistantMessage: AgentMessage = {
        id: newMessageId(),
        role: "assistant",
        content,
        mode: "agent",
        at: new Date().toISOString(),
        proposedActions: reply.proposedActions,
        toolSteps,
        citations,
      };

      updateThreadMessages(threadId, (prev) => [...prev, assistantMessage]);

      if (permission === "auto" && reply.proposedActions?.length) {
        void (async () => {
          const failures: string[] = [];
          const followUps: string[] = [];
          const followUpCitations: NonNullable<AgentMessage["citations"]> = [];
          for (const action of reply.proposedActions!) {
            if (action.kind === "web_search" && isLookupAutoWebSearchQuestion(trimmed)) {
              continue;
            }
            const result = await runAction(action);
            if (!result.ok) {
              failures.push(result.message);
              continue;
            }
            if (action.kind === "web_search") {
              const followUp = webSearchFollowUpContent(result);
              if (followUp) followUps.push(followUp);
              if (result.citations?.length) {
                followUpCitations.push(...result.citations);
              }
              continue;
            }
          }
          if (failures.length === 0 && followUps.length === 0 && followUpCitations.length === 0) {
            return;
          }
          updateThreadMessages(threadId, (prev) =>
            prev.map((message) => {
              if (message.id !== assistantMessage.id) return message;
              const blocks = [message.content, ...failures, ...followUps].filter(Boolean);
              return {
                ...message,
                content: blocks.join("\n\n"),
                proposedActions: undefined,
                citations: [...(message.citations ?? []), ...followUpCitations],
              };
            })
          );
        })();
      }
      } catch (err) {
        // A user-initiated cancel is not an error — swallow it silently.
        if (!isAgentAbort(err)) throw err;
      } finally {
        setInflight((current) => (current?.threadId === threadId ? null : current));
      }
    },
    [context, indicators, evidence, sourcesById, threads, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions, dispositions, integrations, integrationSyncEvents, intelligenceRequirements, watchlists, lookupResearch, permission, updateThreadMessages, runAction, reportMilestone, ensureMcpToolsLoaded]
  );

  const deliverAttachmentReply = useCallback(
    async (trimmed: string, attachments: AgentAttachment[], threadId: string) => {
      try {
        reportMilestone(threadId, "writing");
        const result = await agentAnalyzeAttachmentsAction({
          question: trimmed,
          attachments: attachments.map((a) => ({
            name: a.name,
            kind: a.kind,
            mimeType: a.mimeType,
            text: a.text,
            dataUrl: a.dataUrl,
          })),
        });

        const iocs = sortExtractedIocs(result.iocs);
        const proposedActions = proposedActionsFromExtractedIocs(context.surface, iocs, {
          indicators,
          newId: newMessageId,
        }).map((action) => ({ ...action, status: "pending" as const }));

        const assistantMessage: AgentMessage = {
          id: newMessageId(),
          role: "assistant",
          content: result.prose,
          mode: "agent",
          at: new Date().toISOString(),
          proposedActions: proposedActions.length > 0 ? proposedActions : undefined,
        };
        updateThreadMessages(threadId, (prev) => [...prev, assistantMessage]);

        if (permission === "auto" && proposedActions.length) {
          for (const action of proposedActions) {
            await runAction(action);
          }
        }
      } catch (err) {
        const systemMessage: AgentMessage = {
          id: newMessageId(),
          role: "system",
          content: userFacingError(err, "agent"),
          mode: "agent",
          at: new Date().toISOString(),
        };
        updateThreadMessages(threadId, (prev) => [...prev, systemMessage]);
      } finally {
        setInflight((current) => (current?.threadId === threadId ? null : current));
      }
    },
    [permission, updateThreadMessages, runAction, reportMilestone, context.surface, indicators]
  );

  const deliverArticleReply = useCallback(
    async (question: string, url: string, iocLike: boolean, threadId: string) => {
      try {
        reportMilestone(threadId, "searching", articleUrlHost(url));
        reportMilestone(threadId, "writing");
        const result = await agentAnalyzeArticleAction({ question, url });

        if (!result.ok) {
          updateThreadMessages(threadId, (prev) => [
            ...prev,
            {
              id: newMessageId(),
              role: "system",
              content: result.error ?? "I couldn't read that link.",
              mode: "agent",
              at: new Date().toISOString(),
            },
          ]);
          return;
        }

        const iocs = sortExtractedIocs(result.iocs);
        const actions = proposedActionsFromExtractedIocs(context.surface, iocs, {
          indicators,
          iocLikeUrl: iocLike ? url : undefined,
          newId: newMessageId,
        }).map((action) => ({ ...action, status: "pending" as const }));

        const assistantMessage: AgentMessage = {
          id: newMessageId(),
          role: "assistant",
          content: result.prose,
          mode: "agent",
          at: new Date().toISOString(),
          proposedActions: actions.length > 0 ? actions : undefined,
        };
        updateThreadMessages(threadId, (prev) => [...prev, assistantMessage]);

        if (permission === "auto" && actions.length > 0) {
          await runAction(actions[0]!);
        }
      } catch (err) {
        updateThreadMessages(threadId, (prev) => [
          ...prev,
          {
            id: newMessageId(),
            role: "system",
            content: userFacingError(err, "agent"),
            mode: "agent",
            at: new Date().toISOString(),
          },
        ]);
      } finally {
        setInflight((current) => (current?.threadId === threadId ? null : current));
      }
    },
    [permission, updateThreadMessages, runAction, reportMilestone, context.surface, indicators]
  );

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
        void deliverAttachmentReply(userMessage.content, attachments!, threadId);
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
            threadId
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
      const WARMUP_LINE_MS = 700;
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
    [inflight, context, indicators, pathname, cancelInflight, updateThreadMessages, deliverReply, deliverAttachmentReply, deliverArticleReply, lookupResearch, refreshUsage]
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
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      contextSuggestions,
      lookupResearch,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setPermission,
      setSelectedModel,
      sendMessage,
      stopAgent: cancelInflight,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
      registerLookupResearch,
      registerLookupExecutor,
    }),
    [
      open,
      expanded,
      panelWidth,
      permission,
      selectedModel,
      threads,
      activeThreadId,
      messages,
      context,
      contextSuggestions,
      lookupResearch,
      busy,
      thinking,
      setOpen,
      toggleOpen,
      setExpanded,
      setPanelWidth,
      commitPanelWidth,
      setPermission,
      setSelectedModel,
      sendMessage,
      cancelInflight,
      approveAction,
      rejectAction,
      clearThread,
      createThread,
      switchThread,
      closeThread,
      registerLookupResearch,
      registerLookupExecutor,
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
