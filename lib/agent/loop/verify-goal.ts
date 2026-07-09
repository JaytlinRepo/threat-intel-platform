/**
 * Deterministic research-goal verification — the loop gate (VERIFY step).
 *
 * Separate from synthesis: the model that wrote the answer does not grade it.
 * A goal is met when at least one substantive source is present (claims or citations).
 * The loop iterates only when both structured claims and open-web citations are absent.
 */

import { isLookupCveQuestion } from "../lookup-indicator-analysis";
import {
  isLookupStandaloneAnalystTopic,
  isLookupTechniqueTopicQuestion,
  isLookupThreatActorQuestion,
} from "../lookup-analyst-research";
import { extractTechniqueIdFromQuestion } from "../technique-question";
import { isLookupSessionScopedQuestion } from "../lookup-session-scope";
import { isIndicatorScopedQuestion } from "../session-memory";
import type { AgentResearchRunContext } from "../research-tools/context";
import type { AgentResearchBundle } from "../research-tools/types";
import type { AgentWebCitation } from "../types";
import type { ResearchGoalCriterion, ResearchGoalKind, ResearchGoalVerification } from "./types";

function criterion(id: string, label: string, met: boolean): ResearchGoalCriterion {
  return { id, label, met };
}

export function classifyResearchGoal(
  question: string,
  ctx: AgentResearchRunContext
): ResearchGoalKind {
  if (extractTechniqueIdFromQuestion(question) || isLookupTechniqueTopicQuestion(question)) {
    return "technique";
  }
  if (isLookupCveQuestion(question)) return "cve";
  if (isLookupThreatActorQuestion(question)) return "threat_actor";
  if (
    ctx.surface === "analyst_ide" &&
    ctx.lookupSession &&
    isLookupSessionScopedQuestion(question, ctx.lookupSession)
  ) {
    return "lookup_session";
  }
  if (ctx.surface !== "analyst_ide" && isIndicatorScopedQuestion(question)) {
    return "tenant_indicator";
  }
  if (isLookupStandaloneAnalystTopic(question, ctx.messages ?? [])) {
    return "general_research";
  }
  return "general_research";
}

function hasClaimSource(bundle: AgentResearchBundle, source: string): boolean {
  return bundle.claims.some((claim) => claim.source === source);
}

function hasTool(bundle: AgentResearchBundle, toolId: string): boolean {
  return bundle.tools.some((tool) => tool.toolId === toolId);
}

function buildVerification(
  kind: ResearchGoalKind,
  criteria: ResearchGoalCriterion[],
  met: boolean
): ResearchGoalVerification {
  const missing = met ? [] : criteria.filter((row) => !row.met).map((row) => row.label);
  return { met, kind, criteria, missing };
}

export function verifyResearchGoal(input: {
  question: string;
  ctx: AgentResearchRunContext;
  bundle: AgentResearchBundle;
  webCitations?: AgentWebCitation[];
  webOk: boolean;
}): ResearchGoalVerification {
  const kind = classifyResearchGoal(input.question, input.ctx);
  const webCount = input.webCitations?.length ?? 0;
  const hasWeb = webCount > 0;
  const hasClaims = input.bundle.claims.length > 0;

  switch (kind) {
    case "cve": {
      const hasPlatform = hasClaimSource(input.bundle, "nvd") ||
        hasClaimSource(input.bundle, "cisa_kev") ||
        hasClaimSource(input.bundle, "epss");
      const met = hasPlatform || hasWeb;
      return buildVerification(
        kind,
        [
          criterion("platform_feed", "Platform CVE feed (NVD, KEV, or EPSS)", hasPlatform),
          criterion("open_web", "Open-web advisory citations", hasWeb),
        ],
        met
      );
    }
    case "threat_actor": {
      const hasActor =
        hasClaimSource(input.bundle, "public_reporting") ||
        hasClaimSource(input.bundle, "tenant_threat_group") ||
        hasTool(input.bundle, "mitre_group_lookup");
      const met = hasActor || hasWeb;
      return buildVerification(
        kind,
        [
          criterion("actor_context", "Threat-group brief or tenant record", hasActor),
          criterion("open_web", "Open-web reporting citations", hasWeb),
        ],
        met
      );
    }
    case "technique": {
      const techniqueId = extractTechniqueIdFromQuestion(input.question);
      const hasMitreRef = input.bundle.claims.some(
        (claim) => claim.source === "mitre_attack" && claim.id.startsWith("technique_")
      );
      const met = techniqueId ? hasMitreRef : hasMitreRef || hasWeb;
      return buildVerification(
        kind,
        [
          criterion("mitre_ref", "MITRE ATT&CK technique reference", hasMitreRef),
          criterion("open_web", "Open-web technique context", hasWeb),
        ],
        met
      );
    }
    case "lookup_session": {
      const hasSession =
        hasTool(input.bundle, "lookup_session_analyze") || hasClaims;
      const met = hasSession || hasWeb;
      return buildVerification(
        kind,
        [
          criterion("session_claims", "Lookup session assessment claims", hasSession),
          criterion("open_web", "Open-web enrichment citations", hasWeb),
        ],
        met
      );
    }
    case "tenant_indicator": {
      const hasIndicator = hasTool(input.bundle, "tenant_indicator_get") || hasClaims;
      return buildVerification(
        kind,
        [criterion("tenant_record", "Tenant indicator record", hasIndicator)],
        hasIndicator
      );
    }
    default: {
      const met = hasClaims || hasWeb;
      return buildVerification(
        kind,
        [
          criterion("structured_claims", "Structured research claims", hasClaims),
          criterion("open_web", "Open-web citations", hasWeb),
        ],
        met
      );
    }
  }
}
