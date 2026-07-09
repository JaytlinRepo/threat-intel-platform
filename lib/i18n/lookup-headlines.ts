import type { AgentLookupResearchContext } from "@/lib/agent/lookup-research-context";
import { formatRoundedScore } from "@/lib/agent/reply-presentation";
import type { AgentPageContext } from "@/lib/agent/types";
import type { Translator } from "./translate";

export function translatedLookupSuggestionHeadline(
  t: Translator,
  context: AgentPageContext,
  research: AgentLookupResearchContext | null
): string {
  if (research?.activeSession) {
    const session = research.activeSession;
    const score =
      session.score !== undefined
        ? t("agent.empty.scoreSuffix", { score: formatRoundedScore(session.score) })
        : "";
    return t("agent.empty.researching", { value: session.normalizedValue, score });
  }

  if (research?.compare) {
    return t("agent.empty.comparing", {
      left: research.compare.left,
      right: research.compare.right,
    });
  }

  if (research?.activeTabKind === "bulk") {
    const count = research.bulkValues.length;
    return count === 1
      ? t("agent.empty.bulkOne", { count })
      : t("agent.empty.bulkMany", { count });
  }

  if (research && research.recentHistory.length > 0) {
    const count = research.recentHistory.length;
    return count === 1
      ? t("agent.empty.historyOne", { count })
      : t("agent.empty.historyMany", { count });
  }

  return t("agent.empty.start", { location: context.locationLabel });
}
