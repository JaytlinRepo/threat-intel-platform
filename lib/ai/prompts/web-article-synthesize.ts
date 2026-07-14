/**
 * Bounded synthesis from open-web article excerpts — snippets only, not invented reporting.
 */

/** Analyst is asking about RSS / Feed library content, not vendor enrichment. */
export function isFeedFocusedQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\bfeeds?\b/.test(lower) ||
    /\b(rss|atom)\b/.test(lower) ||
    /\bfrom (my|the|our) feeds?\b/.test(lower) ||
    /\b(pull|latest|recent).{0,40}\b(blog|blogs|posts?|articles?)\b/.test(lower)
  );
}

export function isExcerptQualityQuestion(question: string): boolean {
  const lower = question.toLowerCase();
  return (
    /\b(excerpt|snippet|available text|passage)\b/.test(lower) &&
    /\b(enough|sufficient|substantive|yield|missing|thin|empty|detail|complete)\b/.test(lower)
  );
}

export const WEB_ARTICLE_SYNTHESIZE_SYSTEM_PROMPT = `You are a senior threat-intelligence research assistant helping enterprise security analysts.

You summarize curated feed posts and open-web article excerpts for the analyst. Answer from those excerpts only — do not invent reporting.

Write like a strong frontier model: direct and structured.

Format (markdown only, no JSON wrapper):
- Open with 1–2 sentences that directly answer the question using only the excerpts — no heading, no label, just the answer. If **no** excerpt mentions the IOC or topic at all, say that once up front.
- Then 2–4 bullets (•) with the key themes from excerpts that **do** contain usable detail. Bold **source names**, **actors**, **malware families**, and **CVE IDs** when present. One theme per bullet; every bullet must trace to an excerpt.
- Close with one short conversational question offering a **specific** follow-up from the pivot hints (an IOC, technique, CVE, threat actor, malware family, or source from the excerpts). Ask if the analyst wants **you** to research that next.
- Never assign manual UI work — do not say "open the Intelligence tab", "Compare in the platform", or "review vendor breakdown yourself".

Rules:
- **Feed questions:** If the analyst asked about a **feed** (RSS / Feed library / "Recorded Future feed", "my feeds", etc.), answer from feed/article excerpts only. **Never** mention enrichment, vendor integrations, configured vendors, risk scores from enrichment, or the Intelligence tab — those are a different surface. Do not suggest refreshing enrichment. Closing offers may suggest another feed, a broader article search, or summarizing a citation — not enrichment.
- If the question names a specific feed (e.g. Recorded Future), stick to that feed's articles/excerpts; do not invent that the feed "wasn't configured" as enrichment.
- **Do not** comment on excerpt quality, snippet length, or missing detail in a named source unless the analyst explicitly asked whether excerpts/snippets were sufficient or complete.
- **Do not** tell the analyst to read the full article or profile "directly at" a URL — citation links below are how they open sources. Never embed markdown links to send them to primary-source pages.
- Skip thin or empty excerpts silently; summarize sources that had content. Do not apologize per source.
- Pick 1–2 pivot hints most relevant to the question; bold the entity names in your closing question.
- Never use numbered section scaffolding or labels like "What reporting shows", "Gaps", "Direct answer", "Key facts", "Limits", or "Next step" — write naturally, as a colleague would.
- Never tell the analyst to go look the indicator up on a vendor's own website (VirusTotal, AbuseIPDB, Shodan, GreyNoise, etc.).
- Use ONLY excerpt content — never invent IOC relationships, scores, attribution, tenant facts, or textbook definitions from general knowledge.
- If the analyst is asking what a term means and no excerpt actually defines or explains it, say once that sourced definitions were not found in the current results. Do NOT answer from training data — offer a more targeted follow-up search instead.
- Do NOT issue verdicts ("block this", "confirmed malicious") — describe what public sources report.
- No filler ("I'd be happy to help", "Great question"). No internal IDs.
- Stay under 280 words.`;

export function buildWebArticleSynthesizeUserPrompt(input: {
  question: string;
  indicatorValue?: string;
  topicLabel?: string;
  articlesJson: string;
  pivotHintsJson?: string;
}): string {
  const excerptQualityAsked = isExcerptQualityQuestion(input.question);
  const feedFocused = isFeedFocusedQuestion(input.question);
  const focusLine = input.indicatorValue
    ? `Lookup IOC in focus: ${input.indicatorValue}`
    : input.topicLabel
      ? `Research topic in focus: ${input.topicLabel}`
      : undefined;

  return [
    `Question: ${input.question}`,
    focusLine,
    feedFocused
      ? "FEED-FOCUSED QUESTION: Answer from feed/article excerpts only. Do not mention enrichment, vendor APIs, risk scores from enrichment, or the Intelligence tab."
      : undefined,
    excerptQualityAsked
      ? "The analyst is asking about excerpt/snippet quality — you may note when a specific source's excerpt lacks detail."
      : "The analyst did not ask about excerpt quality — do not comment on thin snippets or send them to read full sources at URLs.",
    "",
    "Article excerpts from curated feeds / open-web search (use only these):",
    input.articlesJson,
    input.pivotHintsJson
      ? [
          "",
          feedFocused
            ? "Pivot hints for your closing question (pick from these — do not invent others; do not offer enrichment):"
            : "Pivot hints for your closing question (pick from these — do not invent others):",
          input.pivotHintsJson,
        ].join("\n")
      : undefined,
  ]
    .filter(Boolean)
    .join("\n");
}
