/**
 * Agent loop types — goal-based research iteration with deterministic verification.
 *
 * Pattern: DISCOVER → PLAN → EXECUTE → VERIFY → ITERATE (until goal met or cap).
 * The verifier is code-first, not LLM self-grading (architectural commitment §6).
 */

import type { AgentResearchBundle } from "../research-tools/types";
import type { AgentWebCitation } from "../types";

/** Hard cap on research-loop iterations — prevents runaway token spend. */
export const AGENT_RESEARCH_LOOP_MAX_ITERATIONS = 3;

export type ResearchGoalKind =
  | "cve"
  | "threat_actor"
  | "technique"
  | "lookup_session"
  | "tenant_indicator"
  | "general_research";

export type ResearchGoalCriterion = {
  id: string;
  label: string;
  met: boolean;
};

export type ResearchGoalVerification = {
  met: boolean;
  kind: ResearchGoalKind;
  criteria: ResearchGoalCriterion[];
  missing: string[];
};

export type AgentResearchLoopIteration = {
  iteration: number;
  webQuery: string;
  webOk: boolean;
  webCitationCount: number;
  verification: ResearchGoalVerification;
};

export type AgentResearchLoopResult = {
  bundle: AgentResearchBundle;
  webCitations: AgentWebCitation[];
  iterations: AgentResearchLoopIteration[];
  terminal: "goal_met" | "max_iterations" | "no_replan";
  finalVerification: ResearchGoalVerification;
};
