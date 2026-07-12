/**
 * Tenant + lookup context passed into agent research tools.
 */

import type { AgentLookupActiveSession } from "../lookup-research-context";
import type { AgentPageContext, AgentMessage } from "../types";
import type { AgentThreadFocus } from "../session-memory";
import type {
  Case,
  Disposition,
  Evidence,
  Indicator,
  Integration,
  IntegrationSyncEvent,
  IntelligenceRequirement,
  Source,
  ThreatGroup,
  Watchlist,
} from "@/lib/types";

export type AgentTenantResearchData = {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  cases: Case[];
  threatGroups: ThreatGroup[];
  /** Closed-loop outcomes — platform agent only; optional for Lookup callers. */
  dispositions?: Disposition[];
  /** Detection-stack connectors (no secrets) — platform agent only. */
  integrations?: Integration[];
  /** Recent push/pull sync telemetry for health. */
  integrationSyncEvents?: IntegrationSyncEvent[];
  intelligenceRequirements?: IntelligenceRequirement[];
  watchlists?: Watchlist[];
};

export type AgentResearchRunContext = {
  question: string;
  surface: string;
  pageContext?: AgentPageContext;
  tenant?: AgentTenantResearchData;
  lookupSession?: AgentLookupActiveSession;
  threadFocus?: AgentThreadFocus;
  indicatorIndex?: Array<Pick<Indicator, "id" | "type" | "value">>;
  messages?: AgentMessage[];
};
