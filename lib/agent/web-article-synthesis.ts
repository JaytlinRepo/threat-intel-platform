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
    const valueHint = input.indicatorValue ? ` that mention **${input.indicatorValue}**` : "";
    return [
      `I didn't find matching articles in curated threat-intel feeds${valueHint}.`,
      "Use the search links below to hunt public reporting — verify any claims against vendor enrichment in **Intelligence**.",
    ].join("\n\n");
  }

  const bullets = substantive.map((citation) => {
    const snippet = trimSnippet(citation.snippet);
    const lead = snippet ? ` — ${snippet}` : "";
    return `• **${citation.title}**${lead}`;
  });

  return [
    "Here's what public reporting surfaced:",
    bullets.join("\n"),
    "_Summarized from feed excerpts and search snippets — open the links and verify against primary sources before acting._",
  ].join("\n\n");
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
