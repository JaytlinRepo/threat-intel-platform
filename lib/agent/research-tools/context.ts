/**
 * Tenant + lookup context passed into agent research tools.
 */

import type { AgentLookupActiveSession } from "../lookup-research-context";
import type { AgentPageContext, AgentMessage } from "../types";
import type { AgentThreadFocus } from "../session-memory";
import type { Case, Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";

export type AgentTenantResearchData = {
  indicators: Indicator[];
  evidence: Evidence[];
  sources: Record<string, Source>;
  cases: Case[];
  threatGroups: ThreatGroup[];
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
