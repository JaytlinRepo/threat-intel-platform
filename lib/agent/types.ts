import type { EntityKind } from "@/lib/entity-overlay-paths";
import type { IndicatorTab } from "@/lib/indicator-detail-tabs";
import type { AgentFocusMaterial } from "./context-material";
import type { AgentAttachmentMeta } from "./attachments";

/** @deprecated Legacy message tag — new messages always use agent. */
export type AgentChatMode = "agent";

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
  /** Desktop research-browser extract (Intellescope Desktop only). */
  desktopResearchMaterial?: string;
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
  | "update_indicator_tags"
  | "lookup_refresh"
  | "lookup_open_session"
  | "lookup_compare"
  | "web_search"
  | "browser_navigate"
  | "ire_create"
  | "ire_rename"
  | "ire_update_note"
  | "ire_delete"
  | "ire_add_entity"
  | "ire_select";

export interface AgentProposedAction {
  id: string;
  kind: AgentActionKind;
  label: string;
  detail?: string;
  payload: Record<string, string>;
}

/** Destructive / irreversible / billable — never auto-execute; wait for confirm. */
export function agentActionRequiresConfirm(kind: AgentActionKind): boolean {
  return (
    kind === "ire_delete" ||
    kind === "ire_update_note" ||
    kind === "update_indicator_tags" ||
    kind === "enrich_indicator"
  );
}

export type AgentActionStatus = "pending" | "approved" | "rejected" | "executed" | "failed";

export interface AgentToolStep {
  id: string;
  label: string;
  detail?: string;
  expanded?: boolean;
  /** True for calls to a user-connected external service (e.g. an MCP tool). */
  external?: boolean;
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

/** Where a citation came from — Feed library hits are labeled in Sources. */
export type AgentCitationOrigin =
  | "feed_library"
  | "rss"
  | "freshrss"
  | "tavily"
  | "deterministic"
  | "vendor";

export interface AgentWebCitation {
  title: string;
  url: string;
  snippet?: string;
  /** Present when the hit came from a known search path (web_search). */
  origin?: AgentCitationOrigin;
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  mode: AgentChatMode;
  at: string;
  toolSteps?: AgentToolStep[];
  proposedActions?: Array<AgentProposedAction & { status: AgentActionStatus }>;
  citations?: AgentWebCitation[];
  /** Files/images the user attached to this message (metadata only, no payload). */
  attachments?: AgentAttachmentMeta[];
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
  permission: AgentPermissionMode;
  selectedModel: string;
  threads: AgentThread[];
  activeThreadId: string;
}
