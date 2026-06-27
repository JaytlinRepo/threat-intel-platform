import type { EntityKind } from "@/lib/entity-overlay-paths";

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
  workbenchTab?: string;
  workbenchQuery?: string;
  routeIndicatorId?: string;
  routeThreatGroupId?: string;
  routeCaseId?: string;
  overlayStack: AgentContextEntity[];
  focus?: AgentContextEntity;
  summary: string;
}

export type AgentActionKind =
  | "navigate"
  | "open_entity"
  | "run_search"
  | "generate_report"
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

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  mode: AgentChatMode;
  at: string;
  toolSteps?: AgentToolStep[];
  proposedActions?: Array<AgentProposedAction & { status: AgentActionStatus }>;
}

export interface AgentSessionState {
  open: boolean;
  expanded: boolean;
  mode: AgentChatMode;
  permission: AgentPermissionMode;
  selectedModel: string;
  messages: AgentMessage[];
}
