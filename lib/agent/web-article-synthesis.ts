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

// A single hit here is enough to call a snippet marketing copy — CTAs and
// site-chrome that never appear in substantive threat reporting.
const MARKETING_STRONG = [
  /\b(request|book|schedule|get) a demo\b/i,
  /\bfree trial\b/i,
  /\bget started\b/i,
  /\b(contact|talk to) (us|sales)\b/i,
  /\bsign up\b/i,
  /\bsubscribe\b/i,
  /\ball rights reserved\b/i,
  /\bprivacy policy\b/i,
  /\bcookie(s| policy| preferences)\b/i,
  /\bthe trusted[\w\s]{0,30}platform\b/i,
  /\baudit-ready\b/i,
];

// Softer marketing tells — one can appear in a real article, so require two.
const MARKETING_SOFT = [
  /\bindustry-leading\b/i,
  /\bleading provider\b/i,
  /\btrusted by\b/i,
  /\bworld-class\b/i,
  /\bbest-in-class\b/i,
  /\bcutting-edge\b/i,
  /\bnext-gen(eration)?\b/i,
  /\bsingle pane of glass\b/i,
  /\bseamless(ly)?\b/i,
  /\bempower(s|ing)?\b/i,
  /\bintelligent automation\b/i,
  /\bexpert insight\b/i,
  /\bend-to-end\b/i,
  /\breal[- ]time\b/i,
  /\bremoving the risk\b/i,
  /\bkeeping you aligned\b/i,
  /\byour central\b/i,
];

/**
 * True when a snippet reads as vendor landing-page / marketing copy rather than
 * substantive reporting — so we never echo it back as if it answered the query.
 */
export function looksLikeMarketingBoilerplate(text: string): boolean {
  if (!text) return false;
  if (MARKETING_STRONG.some((re) => re.test(text))) return true;
  return MARKETING_SOFT.reduce((n, re) => n + (re.test(text) ? 1 : 0), 0) >= 2;
}

/** First substantive (non-boilerplate) snippet across the citations, if any. */
function pickInformativeSnippet(citations: AgentWebCitation[]): string | undefined {
  for (const citation of citations) {
    const snippet = trimSnippet(citation.snippet, 200);
    if (snippet && !looksLikeMarketingBoilerplate(snippet)) return snippet;
  }
  return undefined;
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

  const detail = pickInformativeSnippet(substantive);

  // Results exist but every excerpt is vendor/marketing copy — don't pass it off
  // as reporting. Say so, and keep the links available.
  if (!detail) {
    const count =
      substantive.length === 1
        ? `one public reference`
        : `${substantive.length} public references`;
    return [
      `I found ${count} on${subjectPhrase}, but they read as vendor or marketing pages rather than substantive reporting.`,
      "The citation links below open the sources directly — want me to try a more targeted search or dig into a specific one?",
    ].join("\n\n");
  }

  const lead =
    substantive.length === 1
      ? `I found one public reference on${subjectPhrase}.`
      : `I found ${substantive.length} public references on${subjectPhrase}.`;

  return [lead, detail, "_Citation links below open the primary sources._"].filter(Boolean).join("\n\n");
}

export function buildWebArticleSynthesisInput(citations: AgentWebCitation[]): string {
  const { substantive } = partitionArticleWebCitations(citations);
  return JSON.stringify(
    substantive.map((citation, index) => {
      const excerpt = trimSnippet(citation.snippet, 400);
      return {
        id: `web_article_${index}`,
        title: citation.title.replace(/\*\*/g, ""),
        url: citation.url,
        // Drop vendor/marketing excerpts so the model can't be seduced into
        // summarizing landing-page copy as if it were reporting.
        excerpt: looksLikeMarketingBoilerplate(excerpt) ? "" : excerpt,
      };
    }),
    null,
    2
  );
}
