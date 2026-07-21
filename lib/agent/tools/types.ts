/**
 * Agent tool registry — typed tools the investigation agent can plan and execute.
 * Planning stays code-first (orchestrate.ts); execution goes through execute-action.ts.
 */

import type { AgentLookupResearchContext } from "../lookup-research-context";
import type { AgentIreWorkspaceContext } from "../ire-research-context";
import type { AgentContextMaterial } from "../context-material";
import type { AgentPageContext, AgentProposedAction, AgentToolStep } from "../types";
import type { AgentThreadFocus } from "../session-memory";
import type { Indicator } from "@/lib/types";

export type AgentToolSurface = "platform" | "lookup" | "both";

export type AgentToolId =
  | "web_search"
  | "workbench_search"
  | "navigate"
  | "open_entity"
  | "enrich_indicator"
  | "cve_lookup"
  | "mitre_group_lookup"
  | "mitre_technique_lookup"
  | "tenant_indicator_get"
  | "tenant_threat_group_get"
  | "tenant_case_search"
  | "tenant_search"
  | "tenant_disposition_search"
  | "tenant_detection_stack_health"
  | "lookup_session_analyze"
  | "generate_report"
  | "create_case"
  | "submit_indicator"
  | "lookup_refresh"
  | "lookup_open_session"
  | "lookup_compare"
  | "browser_navigate"
  | "ire_workspace"
  | "describe_context"
  | "platform_help";

export type AgentToolPlanInput = {
  question: string;
  context: AgentPageContext;
  indicators: Array<Pick<Indicator, "id" | "type" | "value">>;
  material?: AgentContextMaterial;
  threadFocus?: AgentThreadFocus;
  lookupResearch?: AgentLookupResearchContext | null;
  ireWorkspace?: AgentIreWorkspaceContext | null;
};

export type AgentToolDefinition = {
  id: AgentToolId;
  label: string;
  surfaces: AgentToolSurface[];
  /** Analyst-facing: when the orchestrator selects this tool. */
  whenToUse: string;
  matches: (input: AgentToolPlanInput) => boolean;
  plan: (input: AgentToolPlanInput) => {
    toolStep: AgentToolStep;
    actions: AgentProposedAction[];
  } | null;
};

export type AgentOrchestrationPlan = {
  toolSteps: AgentToolStep[];
  actions: AgentProposedAction[];
  primaryToolId?: AgentToolId;
};
