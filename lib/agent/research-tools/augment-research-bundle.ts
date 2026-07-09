/**
 * Ensure platform research tools run before web-only synthesis gives up.
 */

import { extractTechniqueIdFromQuestion } from "../technique-question";
import { isLookupCveQuestion } from "../lookup-indicator-analysis";
import {
  isLookupTechniqueTopicQuestion,
  isLookupThreatActorQuestion,
} from "../lookup-analyst-research";
import { isLookupConversationFollowUpQuestion, resolveActorFromConversation } from "../lookup-session-scope";
import type { AgentResearchRunContext } from "./context";
import { runCveLookupTool } from "./cve-lookup";
import {
  runMitreGroupLookupTool,
  runMitreTechniqueLookupTool,
} from "./mitre-group-lookup";
import type { AgentResearchBundle, AgentResearchToolResult } from "./types";

function hasTool(bundle: AgentResearchBundle, toolId: string): boolean {
  return bundle.tools.some((tool) => tool.toolId === toolId);
}

function mergeTool(
  tools: AgentResearchToolResult[],
  tool: AgentResearchToolResult | null
): AgentResearchToolResult[] {
  if (!tool) return tools;
  if (tools.some((row) => row.toolId === tool.toolId)) return tools;
  return [...tools, tool];
}

export function augmentResearchBundle(
  question: string,
  bundle: AgentResearchBundle,
  ctx: AgentResearchRunContext
): AgentResearchBundle {
  const messages = ctx.messages ?? [];
  const conversationActor = isLookupConversationFollowUpQuestion(question)
    ? resolveActorFromConversation(messages)
    : null;

  let tools = [...bundle.tools];

  if (
    (extractTechniqueIdFromQuestion(question) || isLookupTechniqueTopicQuestion(question)) &&
    !hasTool(bundle, "mitre_technique_lookup")
  ) {
    tools = mergeTool(tools, runMitreTechniqueLookupTool(question));
  }

  if (isLookupCveQuestion(question) && !hasTool(bundle, "cve_lookup")) {
    tools = mergeTool(tools, runCveLookupTool(question));
  }

  if (
    isLookupThreatActorQuestion(question, conversationActor) &&
    !hasTool(bundle, "mitre_group_lookup") &&
    !(
      ctx.tenant &&
      ctx.surface !== "analyst_ide" &&
      /\b(our|we|my)\b/i.test(question) &&
      /\b(indicators?|iocs?)\b/i.test(question)
    )
  ) {
    tools = mergeTool(tools, runMitreGroupLookupTool(question, conversationActor));
  }

  return {
    tools,
    claims: tools.flatMap((tool) => tool.claims),
  };
}

export function hasPlatformResearchAnswer(
  question: string,
  bundle: AgentResearchBundle
): boolean {
  if (extractTechniqueIdFromQuestion(question)) {
    return bundle.claims.some(
      (claim) => claim.source === "mitre_attack" && claim.id.startsWith("technique_")
    );
  }

  if (isLookupCveQuestion(question)) {
    return bundle.claims.some((claim) =>
      ["nvd", "cisa_kev", "epss"].includes(claim.source)
    );
  }

  if (isLookupThreatActorQuestion(question)) {
    return bundle.claims.some((claim) =>
      ["public_reporting", "tenant_threat_group"].includes(claim.source)
    );
  }

  return false;
}
