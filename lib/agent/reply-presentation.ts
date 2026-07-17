/**
 * Agent reply formatting — structured, analyst-facing prose (not raw dumps).
 */

import { SCORE_MAX, bucketFromScore } from "@/lib/scoring";
import type { AgentLookupActiveSession } from "./lookup-research-context";
import type { AgentProposedAction } from "./types";

// Only the four score buckets are surfaced as verdict labels.
const SEVERITY_PLAIN: Record<string, string> = {
  critical: "critical priority",
  high: "elevated concern",
  medium: "moderate concern",
  low: "lower concern",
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
      "Want me to **refresh enrichment** and walk through what your configured vendors return? The score is derived from that evidence, not hand-tagged."
    );
  }

  const rounded = formatRoundedScore(score);
  const bucket = session.severity ?? bucketFromScore(score);
  const severityPlain = SEVERITY_PLAIN[bucket] ?? bucket.replace(/_/g, " ");

  // Verdict-first when the score was suppressed as noise: lead with WHY it's low,
  // not with the mechanics. Detection-grade consensus said clean; the malicious
  // pull was all soft attribution/community reports.
  if (session.noiseSuppressed) {
    const wouldHaveRead =
      session.suppressedFromScore !== undefined
        ? ` Left unadjusted it would have read about **${formatRoundedScore(session.suppressedFromScore)}**, but that's accumulated noise, not a detection.`
        : "";
    return joinAgentSections(
      `**${session.normalizedValue}** scores **${rounded}** / ${SCORE_MAX} — **${severityPlain}**, and I've held it there deliberately.`,
      `Your **detection-grade sources** (AV-engine consensus, GreyNoise) classify it **clean**. The only malicious signals are **soft** — open-source pulses, community votes, and low-confidence feed tags — so the score is discounted as noise rather than treated as attribution.${wouldHaveRead}`,
      "Treat the community-sourced malware/campaign labels here as **unverified**: they're crowd-contributed, not first-party detections. Want me to break the evidence down by source tier, refresh vendors, or compare a cleaner IOC from your history?"
    );
  }
  const evidenceLine =
    session.evidenceCount > 0
      ? `${session.evidenceCount} evidence factor${session.evidenceCount === 1 ? "" : "s"} contributed`
      : "no evidence factors recorded yet";
  const vendorLine =
    session.vendorSourceCount > 0
      ? `${session.vendorSourceCount} configured vendor source${session.vendorSourceCount === 1 ? "" : "s"} returned claims`
      : "no vendor enrichment loaded yet";

  const interpretation =
    bucket === "low"
      ? "The balance of evidence leans toward lower malicious confidence — still review contradictions and your own context before closing out."
      : "Corroborating malicious-oriented signals outweigh benign ones in the current bundle — want me to walk through where vendors disagree?";

  return joinAgentSections(
    `The threat score for **${session.normalizedValue}** is **${rounded}** / ${SCORE_MAX} — **${severityPlain}**.`,
    `That score is **computed from evidence**, not applied as a tag. Here, ${evidenceLine}; ${vendorLine}.`,
    interpretation,
    session.hasBrief
      ? "A synthesized **brief** is already available if you want a cross-source narrative."
      : "Want me to **generate a brief** from the vendor bundle?",
    "Want me to **compare** another IOC from your history, **refresh** vendors if data is stale, or dig into a related technique or peer?"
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
        `I'll search public sources for **${action.payload.query ?? action.detail ?? "this topic"}** and summarize what reporting says, with citation links.`,
        "Summaries are bounded to retrieved excerpts — not autonomous verdicts.",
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
      `${vendorPart}; ${evidencePart}.`,
      session.hasBrief
        ? "A **brief** is ready if you want synthesized context."
        : "Want me to **generate a brief** from what's loaded?",
      "Want me to **refresh enrichment**, **compare** with another IOC from your history, **reopen** a prior lookup, or run a **cited web search**?"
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
