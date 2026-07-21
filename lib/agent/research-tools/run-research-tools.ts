/**
 * Code-planned research tool runner — CVE, MITRE, tenant, and lookup session tools.
 */

import { shouldUseWorkbenchSearch, resolveAppNavigation } from "../app-routes";
import {
  isLookupDeepAnalysisQuestion,
  isLookupCveQuestion,
  isLookupAssociationQuestion,
} from "../lookup-indicator-analysis";
import {
  isLookupStandaloneAnalystTopic,
  isLookupTechniqueTopicQuestion,
  isLookupThreatActorQuestion,
} from "../lookup-analyst-research";
import {
  isLookupActorFollowUpQuestion,
  isLookupConversationFollowUpQuestion,
  isLookupSessionScopedQuestion,
  resolveActorFromConversation,
} from "../lookup-session-scope";
import { isIndicatorScopedQuestion } from "../session-memory";
import type { AgentResearchRunContext } from "./context";
import { runAssociatedIocLookupTool } from "./associated-ioc-lookup";
import { runCveLookupTool } from "./cve-lookup";
import { runLookupSessionAnalyzeTool } from "./lookup-session";
import {
  runMitreGroupLookupTool,
  runMitreTechniqueLookupTool,
} from "./mitre-group-lookup";
import { runTenantCaseSearchTool } from "./tenant-case-search";
import { runTenantDetectionStackHealthTool } from "./tenant-detection-stack";
import { runTenantDispositionSearchTool } from "./tenant-dispositions";
import { runTenantIndicatorGetTool } from "./tenant-indicator";
import { runTenantSearchTool } from "./tenant-search";
import { runTenantThreatGroupGetTool } from "./tenant-threat-group";
import type { AgentResearchBundle } from "./types";

export function shouldRunAgentResearchTools(
  question: string,
  ctx?: Pick<
    AgentResearchRunContext,
    "surface" | "lookupSession" | "tenant" | "pageContext" | "messages"
  >
): boolean {
  const messages = ctx?.messages ?? [];
  if (
    isLookupStandaloneAnalystTopic(question, messages) ||
    isLookupCveQuestion(question) ||
    isLookupThreatActorQuestion(
      question,
      isLookupConversationFollowUpQuestion(question)
        ? resolveActorFromConversation(messages)
        : null
    ) ||
    isLookupTechniqueTopicQuestion(question)
  ) {
    return true;
  }

  if (
    (ctx?.surface === "analyst_ide" || ctx?.surface === "enterprise_lookup") &&
    ctx.lookupSession
  ) {
    if (isLookupAssociationQuestion(question)) return true;
    if (isLookupDeepAnalysisQuestion(question)) return true;
    if (isLookupSessionScopedQuestion(question, ctx.lookupSession)) return true;
  }

  // Platform / enterprise inventory surfaces — standalone Lookup (analyst_ide)
  // never enters this branch. Enterprise Lookup does: it has tenant inventory and
  // needs disposition / indicator / search tools when the analyst asks about
  // environment outcomes (with or without an active enrichment session).
  if (ctx?.surface !== "analyst_ide" && ctx?.tenant) {
    // "open intelligence tab" / "go to dashboards" are UI navigation, not research.
    if (resolveAppNavigation(question)) return false;
    if (isLookupAssociationQuestion(question)) return true;
    if (isIndicatorScopedQuestion(question)) return true;
    if (shouldUseWorkbenchSearch(question)) return true;
    if (/\b(cases?|investigation)\b/i.test(question)) return true;
    if (ctx.pageContext?.focus?.kind === "threat_group") return true;
    if (
      /\b(disposition|bypassed?|bypass cause|false positives?|detection stack|connector|integration|degraded|disconnected)\b/i.test(
        question
      )
    ) {
      return true;
    }
  }

  return false;
}

export function runAgentResearchTools(
  question: string,
  ctx: AgentResearchRunContext = { question, surface: "platform" }
): AgentResearchBundle {
  const tools = [];
  const messages = ctx.messages ?? [];
  const conversationActor = isLookupConversationFollowUpQuestion(question)
    ? resolveActorFromConversation(messages)
    : null;

  if (
    ctx.lookupSession &&
    (ctx.surface === "analyst_ide" || ctx.surface === "enterprise_lookup")
  ) {
    if (isLookupAssociationQuestion(question)) {
      const associated = runAssociatedIocLookupTool(ctx);
      if (associated) tools.push(associated);
    } else if (isLookupSessionScopedQuestion(question, ctx.lookupSession)) {
      const sessionTool = runLookupSessionAnalyzeTool(ctx.lookupSession, question);
      tools.push(sessionTool);
    }
  }

  if (
    ctx.tenant &&
    ctx.surface !== "analyst_ide" &&
    isLookupAssociationQuestion(question)
  ) {
    const associated = runAssociatedIocLookupTool(ctx);
    if (associated) tools.push(associated);
  }

  if (isLookupCveQuestion(question)) {
    const cve = runCveLookupTool(question);
    if (cve) tools.push(cve);
  }

  if (isLookupThreatActorQuestion(question, conversationActor)) {
    const group = runMitreGroupLookupTool(question, conversationActor);
    if (group) tools.push(group);
    const tenantGroup = runTenantThreatGroupGetTool(ctx);
    if (tenantGroup) tools.push(tenantGroup);
  }

  if (isLookupTechniqueTopicQuestion(question)) {
    const technique = runMitreTechniqueLookupTool(question);
    if (technique) tools.push(technique);
  }

  if (ctx.tenant && ctx.surface !== "analyst_ide") {
    const dispositions = runTenantDispositionSearchTool(ctx);
    if (dispositions) tools.push(dispositions);

    const stackHealth = runTenantDetectionStackHealthTool(ctx);
    if (stackHealth) tools.push(stackHealth);

    const indicator = runTenantIndicatorGetTool(ctx);
    if (indicator) tools.push(indicator);

    const tenantGroup =
      ctx.pageContext?.focus?.kind === "threat_group"
        ? runTenantThreatGroupGetTool(ctx)
        : null;
    if (tenantGroup) tools.push(tenantGroup);

    const caseSearch = runTenantCaseSearchTool(ctx);
    if (caseSearch) tools.push(caseSearch);

    const search = runTenantSearchTool(ctx);
    if (search) tools.push(search);
  }

  const claims = tools.flatMap((tool) => tool.claims);

  return { tools, claims };
}
