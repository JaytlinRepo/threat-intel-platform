"use client";

import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import { buildAgentReply } from "@/lib/agent/respond";
import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import type { AgentIreWorkspaceContext } from "@/lib/agent/ire-research-context";
import { enrichLookupAgentDeliverReply, webSearchFollowUpContent } from "@/lib/agent/lookup-deliver";
import { enrichPlatformAgentDeliverReply } from "@/lib/agent/platform-deliver";
import { agentWebSearchAction } from "@/lib/agent/web-search-actions";
import { agentSynthesizeResearchAction } from "@/lib/agent/research-synthesize-actions";
import { agentPlanToolsAction } from "@/lib/agent/plan-tools-actions";
import { agentAnalyzeAttachmentsAction } from "@/lib/agent/attachment-actions";
import { agentAnalyzeArticleAction } from "@/lib/agent/article-actions";
import { agentRunMcpToolAction } from "@/lib/agent/mcp-tool-actions";
import { ideListMcpServersAction } from "@/lib/ide/mcp-actions";
import { ideResolveMatchedSkillAction } from "@/lib/ide/skill-actions";
import { buildMcpPlannerCallId, type LoopMcpTool } from "@/lib/agent/loop/llm-tool-loop";
import { articleUrlHost } from "@/lib/agent/article-link";
import { proposedActionsFromExtractedIocs } from "@/lib/agent/extracted-ioc-actions";
import { sortExtractedIocs, type AgentAttachment } from "@/lib/agent/attachments";
import { agentSynthesizeWebArticleAction } from "@/lib/agent/web-article-synthesize-actions";
import { buildThreadFocus } from "@/lib/agent/session-memory";
import { isAgentAbort, raceAbort } from "@/lib/agent/abort";
import { isLookupPath } from "@/lib/lookup-product";
import { userFacingError } from "@/lib/user-facing-errors";
import { isLookupAutoWebSearchQuestion } from "@/lib/agent/lookup-indicator-analysis";
import { newMessageId } from "@/components/agent/agent-message-helpers";
import type { AgentInflightState } from "@/components/agent/use-agent-inflight";
import type {
  AgentMessage,
  AgentPageContext,
  AgentPermissionMode,
  AgentThread,
} from "@/lib/agent/types";
import { agentActionRequiresConfirm } from "@/lib/agent/types";
import type {
  Case,
  ClusterDefinition,
  Disposition,
  Evidence,
  Indicator,
  IndicatorCveLink,
  IntelligenceRequirement,
  Integration,
  IntegrationSyncEvent,
  Source,
  ThreatGroup,
  Vulnerability,
  Watchlist,
} from "@/lib/types";

export interface UseAgentToolLoopParams {
  pathname: string;
  context: AgentPageContext;
  indicators: Indicator[];
  evidence: Evidence[];
  sourcesById: Record<string, Source>;
  threads: AgentThread[];
  vulnerabilities: Vulnerability[];
  indicatorCveLinks: IndicatorCveLink[];
  cases: Case[];
  threatGroups: ThreatGroup[];
  clusterDefinitions: ClusterDefinition[];
  dispositions: Disposition[];
  integrations: Integration[];
  integrationSyncEvents: IntegrationSyncEvent[];
  intelligenceRequirements: IntelligenceRequirement[];
  watchlists: Watchlist[];
  lookupResearch: AgentLookupResearchContext | null;
  ireWorkspace: AgentIreWorkspaceContext | null;
  permission: AgentPermissionMode;
  updateThreadMessages: (threadId: string, updater: (messages: AgentMessage[]) => AgentMessage[]) => void;
  runAction: (
    action: NonNullable<AgentMessage["proposedActions"]>[number]
  ) => Promise<{ ok: boolean; message: string; citations?: AgentMessage["citations"] }>;
  reportMilestone: (threadId: string, kind: "planning" | "searching" | "writing", detail?: string) => void;
  setInflight: Dispatch<SetStateAction<AgentInflightState | null>>;
}

export interface UseAgentToolLoopResult {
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

/**
 * Owns the research/tool-loop that turns a question into a delivered reply:
 * the deterministic base reply, MCP-tool + web-search + synthesis enrichment
 * (Lookup vs enterprise surfaces), and the dedicated attachment/article-link
 * analysis paths.
 */
export function useAgentToolLoop({
  pathname,
  context,
  indicators,
  evidence,
  sourcesById,
  threads,
  vulnerabilities,
  indicatorCveLinks,
  cases,
  threatGroups,
  clusterDefinitions,
  dispositions,
  integrations,
  integrationSyncEvents,
  intelligenceRequirements,
  watchlists,
  lookupResearch,
  ireWorkspace,
  permission,
  updateThreadMessages,
  runAction,
  reportMilestone,
  setInflight,
}: UseAgentToolLoopParams): UseAgentToolLoopResult {
  const mcpToolsRef = useRef<LoopMcpTool[]>([]);
  const mcpLoadedRef = useRef(false);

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
        ireWorkspace,
        material: {
          indicators,
          vulnerabilities,
          indicatorCveLinks,
          cases,
          threatGroups,
          clusterDefinitions,
          evidence,
          sources: sourcesById,
          dispositions,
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
            if (signal.aborted) break;
            if (action.kind === "web_search" && isLookupAutoWebSearchQuestion(trimmed)) {
              continue;
            }
            if (agentActionRequiresConfirm(action.kind)) {
              continue;
            }
            const result = await runAction(action);
            if (signal.aborted) break;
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
          if (signal.aborted) return;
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
    [context, indicators, evidence, sourcesById, threads, vulnerabilities, indicatorCveLinks, cases, threatGroups, clusterDefinitions, dispositions, integrations, integrationSyncEvents, intelligenceRequirements, watchlists, lookupResearch, ireWorkspace, permission, updateThreadMessages, runAction, reportMilestone, ensureMcpToolsLoaded, setInflight]
  );

  const deliverAttachmentReply = useCallback(
    async (
      trimmed: string,
      attachments: AgentAttachment[],
      threadId: string,
      signal: AbortSignal
    ) => {
      const guard = <T,>(run: () => Promise<T>): Promise<T> => raceAbort(run, signal);
      try {
        reportMilestone(threadId, "writing");
        const result = await guard(() =>
          agentAnalyzeAttachmentsAction({
            question: trimmed,
            attachments: attachments.map((a) => ({
              name: a.name,
              kind: a.kind,
              mimeType: a.mimeType,
              text: a.text,
              dataUrl: a.dataUrl,
            })),
          })
        );

        if (signal.aborted) return;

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
            if (signal.aborted) break;
            if (agentActionRequiresConfirm(action.kind)) continue;
            await runAction(action);
          }
        }
      } catch (err) {
        if (isAgentAbort(err)) return;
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
    [permission, updateThreadMessages, runAction, reportMilestone, context.surface, indicators, setInflight]
  );

  const deliverArticleReply = useCallback(
    async (
      question: string,
      url: string,
      iocLike: boolean,
      threadId: string,
      signal: AbortSignal
    ) => {
      const guard = <T,>(run: () => Promise<T>): Promise<T> => raceAbort(run, signal);
      try {
        reportMilestone(threadId, "searching", articleUrlHost(url));
        reportMilestone(threadId, "writing");
        const result = await guard(() => agentAnalyzeArticleAction({ question, url }));

        if (signal.aborted) return;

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
          const action = actions[0]!;
          if (!signal.aborted && !agentActionRequiresConfirm(action.kind)) {
            await runAction(action);
          }
        }
      } catch (err) {
        if (isAgentAbort(err)) return;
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
    [permission, updateThreadMessages, runAction, reportMilestone, context.surface, indicators, setInflight]
  );

  return { deliverReply, deliverAttachmentReply, deliverArticleReply };
}
