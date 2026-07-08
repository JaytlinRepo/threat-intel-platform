/**
 * Agent reply formatting — structured, analyst-facing prose (not raw dumps).
 */

import { SCORE_MAX, bucketFromScore } from "@/lib/scoring";
import type { AgentLookupActiveSession } from "./lookup-research-context";
import type { AgentProposedAction } from "./types";

const SEVERITY_PLAIN: Record<string, string> = {
  critical: "critical priority",
  high: "elevated concern",
  medium: "moderate concern",
  low: "lower concern",
  benign: "likely benign",
  unknown: "insufficient evidence",
};

export function joinAgentSections(...sections: Array<string | undefined | null>): string {
  return sections.filter((section) => section && section.trim()).join("\n\n");
}

export function formatRoundedScore(score: number): string {
  return String(Math.round(score));
}

export function isLookupScoreQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bwhat does (this |the )?score mean\b/.test(lower) ||
    /\bexplain (this |the )?score\b/.test(lower) ||
    /\bwhy is (this |it )?(scored|rated|critical|high|low)\b/.test(lower) ||
    /\b(score|scoring|severity|verdict)\b/.test(lower) &&
      /\b(mean|explain|interpret|tell me about)\b/.test(lower)
  );
}

export function explainLookupScore(session: AgentLookupActiveSession): string {
  const score = session.score;
  if (score === undefined) {
    return joinAgentSections(
      `**${session.normalizedValue}** doesn't have a computed score yet.`,
      "Run **refresh enrichment** so vendor sources can return claims — the score is derived from that evidence, not hand-tagged.",
      "**Next:** approve a refresh below, or open the **Intelligence** tab in the lookup panel for source detail."
    );
  }

  const rounded = formatRoundedScore(score);
  const bucket = session.severity ?? bucketFromScore(score);
  const severityPlain = SEVERITY_PLAIN[bucket] ?? bucket.replace(/_/g, " ");
  const evidenceLine =
    session.evidenceCount > 0
      ? `${session.evidenceCount} evidence factor${session.evidenceCount === 1 ? "" : "s"} contributed`
      : "no evidence factors recorded yet";
  const vendorLine =
    session.vendorSourceCount > 0
      ? `${session.vendorSourceCount} configured vendor source${session.vendorSourceCount === 1 ? "" : "s"} returned claims`
      : "no vendor enrichment loaded yet";

  const interpretation =
    bucket === "benign" || bucket === "low"
      ? "The balance of evidence leans toward lower malicious confidence — still review contradictions and your own context before closing out."
      : bucket === "unknown"
        ? "Evidence is thin or conflicting — treat the score as directional, not a verdict."
        : "Corroborating malicious-oriented signals outweigh benign ones in the current bundle — check **Source agreement** in the panel for dissent.";

  return joinAgentSections(
    `The threat score for **${session.normalizedValue}** is **${rounded}** / ${SCORE_MAX} — **${severityPlain}**.`,
    `That score is **computed from evidence**, not applied as a tag. Here, ${evidenceLine}; ${vendorLine}.`,
    interpretation,
    session.hasBrief
      ? "A synthesized **brief** is in the lookup panel if you want narrative context across sources."
      : "When you're ready, generate a **brief** in the lookup panel for a cross-source synthesis you can edit.",
    "**Worth doing next:** compare with another IOC from your history, refresh vendors if data is stale, or run a **web search** for external advisories."
  );
}

export function formatLookupActionReply(
  actions: AgentProposedAction[],
  research: { activeSession?: AgentLookupActiveSession } | null | undefined
): string {
  const action = actions[0];
  if (!action) return "";

  const value =
    research?.activeSession?.normalizedValue ??
    action.payload.value ??
    action.payload.left ??
    "this lookup";

  switch (action.kind) {
    case "lookup_refresh":
      return joinAgentSections(
        `I'll **re-query vendor sources** for **${value}** — GreyNoise, VirusTotal, and anything else you've configured.`,
        "New claims append as evidence; the score and **Source agreement** bar recompute from that bundle.",
        actions.length > 1
          ? "There are a couple more steps queued if you need them."
          : "Approve the step below when you want me to run it."
      );
    case "lookup_open_session":
      if (action.payload.sessionId) {
        return joinAgentSections(
          `I'll **reopen your prior research** on **${action.payload.value ?? value}** so you can pick up where you left off — enrichment, score, and notes intact.`,
          "Approve below to switch the lookup panel to that session."
        );
      }
      return joinAgentSections(
        `I'll **look up ${action.payload.value ?? value}** — vendor enrichment and scoring will run in the lookup panel.`,
        "Approve below to start the lookup."
      );
    case "lookup_compare": {
      const left = action.payload.left ?? "first IOC";
      const right = action.payload.right ?? "second IOC";
      return joinAgentSections(
        `I'll open a **side-by-side compare** for **${left}** and **${right}** from your history.`,
        "Compare is limited to IOCs you've already researched in Lookup — it won't pull enterprise inventory.",
        "Approve below to load the compare view."
      );
    }
    case "web_search":
      return joinAgentSections(
        `I'll search the web for **${action.payload.query ?? action.detail ?? "this topic"}** and return **cited links only** — no autonomous verdict.`,
        "Review snippets yourself before acting; I won't treat web text as platform evidence.",
        "Approve below to run the search."
      );
    default:
      return `${action.label}?`;
  }
}

export function describeLookupSessionNarrative(
  research: {
    activeSession?: AgentLookupActiveSession;
    compare?: { left: string; right: string };
    activeTabKind: "lookup" | "compare" | "bulk" | null;
    bulkValues: string[];
    recentHistory: Array<{ normalizedValue: string }>;
  } | null | undefined
): string {
  if (research?.activeSession) {
    const session = research.activeSession;
    const typeLabel = session.indicatorType.replace(/_/g, " ");
    const scorePart =
      session.score !== undefined
        ? ` Scored **${formatRoundedScore(session.score)}** / ${SCORE_MAX} (${session.severity ?? bucketFromScore(session.score)}).`
        : "";
    const vendorPart =
      session.vendorSourceCount > 0
        ? `${session.vendorSourceCount} vendor source${session.vendorSourceCount === 1 ? "" : "s"} returned claims`
        : "no vendor enrichment yet";
    const evidencePart =
      session.evidenceCount > 0
        ? `${session.evidenceCount} evidence factor${session.evidenceCount === 1 ? "" : "s"}`
        : "no evidence attached yet";

    return joinAgentSections(
      `You're on **${session.normalizedValue}** (${typeLabel}).${scorePart}`,
      `${vendorPart}; ${evidencePart}. The lookup panel holds source resources, ATT&CK mapping, and your notes.`,
      session.hasBrief
        ? "A **brief** is ready in the panel if you want synthesized context."
        : "Generate a **brief** when you want cross-source synthesis.",
      "I can **refresh enrichment**, **compare** with another IOC from your history, **reopen** prior lookups, or run a **cited web search**."
    );
  }

  if (research?.compare) {
    return joinAgentSections(
      `You're comparing **${research.compare.left}** and **${research.compare.right}**.`,
      "Look for overlapping infrastructure, diverging vendor verdicts, or activity-class mismatches.",
      "Ask me to **reopen** either side, or **compare** two other values from your history."
    );
  }

  if (research?.activeTabKind === "bulk" && research.bulkValues.length > 0) {
    return joinAgentSections(
      `You have a **bulk lookup** with ${research.bulkValues.length} IOC${research.bulkValues.length === 1 ? "" : "s"}.`,
      "Select a row to drill in — I can **reopen** any value you've already fetched or **compare** two from this batch."
    );
  }

  if (research && research.recentHistory.length > 0) {
    const recent = research.recentHistory
      .slice(0, 3)
      .map((row) => row.normalizedValue)
      .join(", ");
    return joinAgentSections(
      `You're on **Lookup** with ${research.recentHistory.length} IOC${research.recentHistory.length === 1 ? "" : "s"} in your history (${recent}${research.recentHistory.length > 3 ? ", …" : ""}).`,
      "Look up something new in the search bar, or click a suggestion to **reopen** prior research."
    );
  }

  return joinAgentSections(
    "You're on **Lookup** with no active session yet.",
    "Search for an IOC — I'll help interpret scores, vendor claims, and pivots across **your** research history."
  );
}
