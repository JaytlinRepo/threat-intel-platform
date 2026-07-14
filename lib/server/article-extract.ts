// Server-only article fetch via Tavily's extract endpoint. Tavily fetches the
// page (not our backend), which keeps arbitrary user URLs off our network — the
// SSRF surface stays on their side. Returned text is UNTRUSTED (see the
// attachment analysis prompt's injection framing).

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";
import { extractViaTavily } from "@/lib/server/tavily-extract";

/** Cap page text so a huge page can't blow the token budget. */
const MAX_ARTICLE_CHARS = 16_000;

export interface ExtractedArticle {
  url: string;
  title?: string;
  /** Article body — Markdown (Tavily's default), so the reader can render real
   *  headings/links/lists/images rather than a flat text dump. */
  text: string;
  /** Image URLs pulled from the page, for the reader's lead image / figures. */
  images?: string[];
}

export type ArticleExtractResult =
  | { ok: true; article: ExtractedArticle }
  | { ok: false; error: string };

export async function extractArticle(rawUrl: string): Promise<ArticleExtractResult> {
  const url = rawUrl.trim();
  if (isUnsafeArticleUrl(url)) {
    return { ok: false, error: "That link isn't a public web address I can read." };
  }

  const result = await extractViaTavily(url, {
    maxChars: MAX_ARTICLE_CHARS,
    includeImages: true,
    extractDepth: "advanced",
  });
  if (!result.ok) {
    if (result.error.includes("TAVILY_API_KEY")) {
      return { ok: false, error: "Article reading isn't configured (no web extractor key)." };
    }
    return { ok: false, error: result.error };
  }

  return {
    ok: true,
    article: {
      url: result.hit.url,
      title: result.hit.title,
      text: result.hit.text,
      images: result.hit.images,
    },
  };
}
