import type { EntityKind } from "@/lib/entity-overlay-paths";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import type { AgentFocusMaterial } from "./context-material";

/** Ask = Q&A over platform data + web. Agent = hands-on edits, search, reports. */
export type AgentChatMode = "ask" | "agent";

/** Confirm = propose actions for approval. Auto = act without prompting. */
export type AgentPermissionMode = "confirm" | "auto";

export interface AgentContextEntity {
  kind: EntityKind;
  id: string;
}

export interface AgentPageContext {
  pathname: string;
  surface: string;
  /** Human-readable place in the app, e.g. "Dashboards · Patterns this week". */
  locationLabel: string;
  /** Full sentence describing where the analyst is and what they're viewing. */
  narrative: string;
  workbenchTab?: string;
  workbenchQuery?: string;
  dashboardView?: string;
  intelligenceTab?: string;
  indicatorTab?: IndicatorTab;
  routeIndicatorId?: string;
  routeThreatGroupId?: string;
  routeCaseId?: string;
  routeClusterId?: string;
  /** Indicator ids linked to the open case route, when applicable. */
  caseIndicatorIds?: string[];
  overlayStack: AgentContextEntity[];
  focus?: AgentContextEntity;
  focusMaterial?: AgentFocusMaterial;
  caseMaterial?: AgentFocusMaterial;
  summary: string;
}

export type AgentActionKind =
  | "navigate"
  | "open_entity"
  | "run_search"
  | "generate_report"
  | "create_case"
  | "submit_indicator"
  | "enrich_indicator"
  | "update_indicator_tags";

export interface AgentProposedAction {
  id: string;
  kind: AgentActionKind;
  label: string;
  detail?: string;
  payload: Record<string, string>;
}

export type AgentActionStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

export interface AgentToolStep {
  id: string;
  label: string;
  detail?: string;
  expanded?: boolean;
}

export interface AgentThinkingStep {
  id: string;
  label: string;
  detail?: string;
}

export interface AgentThinkingState {
  steps: AgentThinkingStep[];
  activeIndex: number;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  mode: AgentChatMode;
  at: string;
  toolSteps?: AgentToolStep[];
  proposedActions?: Array<AgentProposedAction & { status: AgentActionStatus }>;
}

export interface AgentThread {
  id: string;
  title: string;
  messages: AgentMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AgentSessionState {
  open: boolean;
  expanded: boolean;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
}
