/**
 * Structured outputs from agent research tools — facts for synthesis, not prose verdicts.
 */

import type { AgentWebCitation } from "../types";

export type AgentResearchClaim = {
  id: string;
  source: string;
  fact: string;
};

export type AgentResearchToolResult = {
  toolId: string;
  label: string;
  detail?: string;
  claims: AgentResearchClaim[];
  citations?: AgentWebCitation[];
};

export type AgentResearchBundle = {
  tools: AgentResearchToolResult[];
  claims: AgentResearchClaim[];
};
