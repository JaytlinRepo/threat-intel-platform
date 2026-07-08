/**
 * Lookup session analyze — vendor assessment claims from the open IOC session.
 */

import type { AgentLookupActiveSession } from "../lookup-research-context";
import { formatRoundedScore, explainLookupScore } from "../reply-presentation";
import { SCORE_MAX } from "@/lib/scoring";
import type { AgentResearchToolResult } from "./types";

export function runLookupSessionAnalyzeTool(
  session: AgentLookupActiveSession,
  _question: string
): AgentResearchToolResult {
  const claims: AgentResearchToolResult["claims"] = [];
  const typeLabel = session.indicatorType.replace(/_/g, " ");

  claims.push({
    id: "lookup_session_value",
    source: "lookup_session",
    fact: `Open lookup: **${session.normalizedValue}** (${typeLabel}).`,
  });

  if (session.score !== undefined) {
    const rounded = formatRoundedScore(session.score);
    claims.push({
      id: "lookup_session_score",
      source: "lookup_verdict",
      fact: `Threat score **${rounded} / ${SCORE_MAX}** (${session.severity ?? "unknown"}) from ${session.evidenceCount} evidence factor${session.evidenceCount === 1 ? "" : "s"}.`,
    });
  }

  if (session.vendorSourceCount > 0) {
    claims.push({
      id: "lookup_session_vendors",
      source: "lookup_enrichment",
      fact: `${session.vendorSourceCount} configured vendor source${session.vendorSourceCount === 1 ? "" : "s"} returned claims in this session.`,
    });
  }

  if (session.assessment) {
    claims.push({
      id: "lookup_session_headline",
      source: "lookup_assessment",
      fact: `**${session.assessment.headline}** — ${session.assessment.summary}`,
    });
    for (const [index, bullet] of session.assessment.bullets.slice(0, 4).entries()) {
      claims.push({
        id: `lookup_session_bullet_${index}`,
        source: "lookup_assessment",
        fact: bullet,
      });
    }
  } else if (session.score !== undefined) {
    const scoreExplain = explainLookupScore(session);
    for (const [index, paragraph] of scoreExplain.split("\n\n").slice(0, 2).entries()) {
      claims.push({
        id: `lookup_session_score_${index}`,
        source: "lookup_verdict",
        fact: paragraph,
      });
    }
  }

  if (session.activityClass && session.activityClass !== "unknown") {
    claims.push({
      id: "lookup_session_activity",
      source: "lookup_session",
      fact: `Activity class: **${session.activityClass.replace(/_/g, " ")}**.`,
    });
  }

  if (session.tags && session.tags.length > 0) {
    claims.push({
      id: "lookup_session_tags",
      source: "lookup_session",
      fact: `Tags: ${session.tags.slice(0, 5).map((tag) => `**${tag}**`).join(", ")}.`,
    });
  }

  return {
    toolId: "lookup_session_analyze",
    label: "Lookup session analyze",
    detail: session.normalizedValue,
    claims,
  };
}
