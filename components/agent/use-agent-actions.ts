"use client";

import { useCallback, type MutableRefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import { executeAgentAction } from "@/lib/agent/execute-action";
import { createCaseFromTemplate } from "@/lib/agent/case-workflow";
import { createIndicatorReportRecord } from "@/lib/agent/report-workflow";
import { executeIreAgentAction } from "@/lib/agent/ire-execute";
import { enrichIndicatorAction } from "@/lib/enrichment/actions";
import { agentWebSearchAction } from "@/lib/agent/web-search-actions";
import { webSearchFollowUpContent } from "@/lib/agent/lookup-deliver";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { workbenchCaseHref } from "@/lib/workbench-tabs";
import { parseIndicatorTab } from "@/lib/indicator-detail-tabs";
import { userFacingError } from "@/lib/user-facing-errors";
import { useStore } from "@/lib/store";
import type { LookupAgentExecutor } from "@/lib/agent/lookup-executor";
import type { AgentMessage, AgentThread } from "@/lib/agent/types";
import { newMessageId } from "@/components/agent/agent-message-helpers";
import { useEntityOverlay } from "@/components/shell/entity-overlay";

type StoreActions = ReturnType<typeof useStore.getState>;

export interface UseAgentActionsParams {
  threads: AgentThread[];
  activeThreadIdRef: MutableRefObject<string>;
  lookupExecutorRef: MutableRefObject<LookupAgentExecutor | null>;
  updateThreadMessages: (threadId: string, updater: (messages: AgentMessage[]) => AgentMessage[]) => void;
  addCase: StoreActions["addCase"];
  appendAudit: StoreActions["appendAudit"];
  addIndicatorReport: StoreActions["addIndicatorReport"];
  applyIndicatorEnrichment: StoreActions["applyIndicatorEnrichment"];
}

export interface UseAgentActionsResult {
  runAction: (
    action: NonNullable<AgentMessage["proposedActions"]>[number]
  ) => Promise<{ ok: boolean; message: string; citations?: AgentMessage["citations"] }>;
  approveAction: (messageId: string, actionId: string) => Promise<void>;
  rejectAction: (messageId: string, actionId: string) => void;
}

/**
 * Owns proposed-action execution: turning an `AgentProposedAction` into a
 * real navigate / open / case-create / enrich / lookup / web-search call,
 * and reflecting approve/reject/executed/failed status back onto the message.
 */
export function useAgentActions({
  threads,
  activeThreadIdRef,
  lookupExecutorRef,
  updateThreadMessages,
  addCase,
  appendAudit,
  addIndicatorReport,
  applyIndicatorEnrichment,
}: UseAgentActionsParams): UseAgentActionsResult {
  const router = useRouter();
  const pathname = usePathname();
  const { open: openEntity, openIndicator } = useEntityOverlay();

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
        createCase: (templateKind, indicatorIds) => {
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
        ireMutate: async (ireAction) => {
          if (!state.currentTenantId || !state.currentUserId) {
            return { ok: false, message: "Not signed in." };
          }
          return executeIreAgentAction(ireAction, {
            tenantId: state.currentTenantId,
            userId: state.currentUserId,
            navigate: (href) => router.push(href),
            pathname,
          });
        },
      });
    },
    [
      router,
      pathname,
      openEntity,
      openIndicator,
      addCase,
      appendAudit,
      addIndicatorReport,
      applyIndicatorEnrichment,
      lookupExecutorRef,
    ]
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
    [updateThreadMessages, activeThreadIdRef]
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
    [threads, activeThreadIdRef, applyActionOutcome, runAction, updateThreadMessages]
  );

  const rejectAction = useCallback(
    (messageId: string, actionId: string) => {
      applyActionOutcome(messageId, actionId, "rejected");
    },
    [applyActionOutcome]
  );

  return { runAction, approveAction, rejectAction };
}
