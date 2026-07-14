/**
 * Partition and format open-web article citations for bounded agent synthesis.
 */

import type { AgentWebCitation } from "./types";
import {
  isLookupTermDefinitionQuestion,
  resolveLookupTermDefinitionLabel,
} from "./term-definition-question";

const SEARCH_HUB_URL_RE = /duckduckgo\.com\/\?q=|google\.com\/search\?q=/i;

export function isSearchHubArticleCitation(citation: { url: string }): boolean {
  return SEARCH_HUB_URL_RE.test(citation.url);
}

export function partitionArticleWebCitations(citations: AgentWebCitation[]): {
  substantive: AgentWebCitation[];
  hubs: AgentWebCitation[];
} {
  const substantive: AgentWebCitation[] = [];
  const hubs: AgentWebCitation[] = [];

  for (const citation of citations) {
    if (!citation.url || citation.url === "#") continue;
    if (isSearchHubArticleCitation(citation)) {
      hubs.push(citation);
    } else {
      substantive.push(citation);
    }
  }

  return { substantive, hubs };
}

function trimSnippet(snippet: string | undefined, max = 220): string {
  const cleaned = (snippet ?? "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned.length <= max) return cleaned;
  return `${cleaned.slice(0, max - 1)}…`;
}

export function formatWebArticlesDeterministic(input: {
  question: string;
  citations: AgentWebCitation[];
  indicatorValue?: string;
  topicLabel?: string;
}): string {
  const { substantive } = partitionArticleWebCitations(input.citations);
  const subjectPhrase = input.indicatorValue
    ? ` **${input.indicatorValue}**`
    : input.topicLabel
      ? ` **${input.topicLabel}**`
      : " this topic";
  const feedFocused = /\bfeeds?\b/i.test(input.question);
  if (substantive.length === 0) {
    const definitionTerm = isLookupTermDefinitionQuestion(input.question)
      ? resolveLookupTermDefinitionLabel(input.question)
      : null;
    if (definitionTerm) {
      return [
        `I couldn't find a clear sourced definition for **${definitionTerm}** in the current search results.`,
        "Want me to try a more targeted search for how security sources define it?",
      ].join("\n\n");
    }
    if (feedFocused) {
      return [
        `I didn’t find feed articles that clearly mention${subjectPhrase}.`,
        "Want me to check another included feed or broaden the article search?",
      ].join("\n\n");
    }
    return [
      `I didn't find curated threat-intel articles that clearly mention${subjectPhrase}.`,
      "The citation links below open broader public searches — want me to summarize anything that looks relevant?",
    ].join("\n\n");
  }

  const lead =
    substantive.length === 1
      ? `I found one public reference on${subjectPhrase}.`
      : `I found ${substantive.length} public references on${subjectPhrase}.`;

  const topSnippet = trimSnippet(substantive[0]?.snippet, 200);
  const detail = topSnippet || undefined;

  return [lead, detail, "_Citation links below open the primary sources._"].filter(Boolean).join("\n\n");
}

export function buildWebArticleSynthesisInput(citations: AgentWebCitation[]): string {
  const { substantive } = partitionArticleWebCitations(citations);
  return JSON.stringify(
    substantive.map((citation, index) => ({
      id: `web_article_${index}`,
      title: citation.title.replace(/\*\*/g, ""),
      url: citation.url,
      excerpt: trimSnippet(citation.snippet, 400),
    })),
    null,
    2
  );
}
