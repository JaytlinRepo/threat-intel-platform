// Server-only article fetch via Tavily's extract endpoint. Tavily fetches the
// page (not our backend), which keeps arbitrary user URLs off our network — the
// SSRF surface stays on their side. Returned text is UNTRUSTED (see the
// attachment analysis prompt's injection framing).

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";

const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";
const EXTRACT_TIMEOUT_MS = 12_000;
/** Cap page text so a huge page can't blow the token budget. */
const MAX_ARTICLE_CHARS = 16_000;

export interface ExtractedArticle {
  url: string;
  title?: string;
  text: string;
}

export type ArticleExtractResult =
  | { ok: true; article: ExtractedArticle }
  | { ok: false; error: string };

export async function extractArticle(rawUrl: string): Promise<ArticleExtractResult> {
  const url = rawUrl.trim();
  if (isUnsafeArticleUrl(url)) {
    return { ok: false, error: "That link isn't a public web address I can read." };
  }

  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: "Article reading isn't configured (no web extractor key)." };
  }

  let response: Response;
  try {
    response = await fetch(TAVILY_EXTRACT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // advanced depth pulls the article body, not just above-the-fold chrome.
      body: JSON.stringify({ api_key: apiKey, urls: [url], extract_depth: "advanced" }),
      signal: AbortSignal.timeout(EXTRACT_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, error: "I couldn't reach that page (it timed out or blocked the request)." };
  }

  if (!response.ok) {
    return { ok: false, error: `I couldn't read that page (HTTP ${response.status}).` };
  }

  const body = (await response.json().catch(() => null)) as {
    results?: Array<{ url?: string; raw_content?: string; title?: string }>;
    failed_results?: Array<{ url?: string; error?: string }>;
  } | null;

  const hit = body?.results?.[0];
  const rawContent = hit?.raw_content?.trim();
  if (!hit || !rawContent) {
    return { ok: false, error: "I reached the page but couldn't extract readable article text from it." };
  }

  return {
    ok: true,
    article: {
      url: hit.url || url,
      title: hit.title?.trim() || undefined,
      text: rawContent.slice(0, MAX_ARTICLE_CHARS),
    },
  };
}
