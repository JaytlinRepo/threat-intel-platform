/**
 * Partition and format open-web article citations for bounded agent synthesis.
 */

import type { AgentWebCitation } from "./types";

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
}): string {
  const { substantive } = partitionArticleWebCitations(input.citations);
  if (substantive.length === 0) {
    const valueHint = input.indicatorValue ? ` **${input.indicatorValue}**` : " this topic";
    return [
      `I didn't find curated threat-intel articles that clearly mention${valueHint}.`,
      "The citation links below open broader public searches — validate anything useful against vendor claims in **Intelligence** before acting.",
    ].join("\n\n");
  }

  const themes = substantive.map((citation) => {
    const snippet = trimSnippet(citation.snippet, 160);
    const source = citation.title.split("·")[0]?.trim() ?? citation.title;
    if (snippet) {
      return `• **${source}** — ${snippet}`;
    }
    return `• **${citation.title}** — open the link for full context.`;
  });

  const lead =
    input.indicatorValue != null
      ? `Public reporting on **${input.indicatorValue}** surfaces ${substantive.length} relevant reference${substantive.length === 1 ? "" : "s"}:`
      : `Public reporting surfaces ${substantive.length} relevant reference${substantive.length === 1 ? "" : "s"}:`;

  return [lead, themes.join("\n"), "_Cross-check excerpts against primary sources and your lookup enrichment._"].join(
    "\n\n"
  );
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
