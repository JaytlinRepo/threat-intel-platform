"use server";

import { extractArticle } from "@/lib/server/article-extract";
import {
  analyzeAgentAttachments,
  type AnalyzeAttachmentsResult,
} from "@/lib/ai/attachment-analyze";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";

export interface AnalyzeArticleResult extends AnalyzeAttachmentsResult {
  ok: boolean;
  url?: string;
  title?: string;
  error?: string;
}

const EMPTY: AnalyzeAttachmentsResult = { prose: "", source: "deterministic", iocs: [] };

/**
 * Fetch a user-linked article (via Tavily extract) and run it through the same
 * untrusted-artifact analysis as file uploads: summary, IOC extraction, and
 * prompt-injection flagging.
 */
export async function agentAnalyzeArticleAction(input: {
  question: string;
  url: string;
}): Promise<AnalyzeArticleResult> {
  if (isUnsafeArticleUrl(input.url)) {
    return { ok: false, error: "That link isn't a public web address I can read.", ...EMPTY };
  }

  const extracted = await extractArticle(input.url);
  if (!extracted.ok) {
    return { ok: false, error: extracted.error, ...EMPTY };
  }

  const { article } = extracted;
  const result = await analyzeAgentAttachments({
    question: `${input.question}\n\n(The text below is the article fetched from a user-supplied URL.)`,
    attachments: [
      {
        // Stable name — title/url go in the body via sanitizeArtifactLabel, not the fence.
        name: "web_article",
        kind: "text",
        mimeType: "text/html",
        text: [
          article.title ? `title: ${article.title}` : null,
          `url: ${article.url}`,
          "",
          article.text,
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
  });

  return { ok: true, url: article.url, title: article.title, ...result };
}

export type ReadArticleResult =
  | { ok: true; url: string; title?: string; text: string; images?: string[] }
  | { ok: false; error: string };

/**
 * Fetch + extract a citation's article for the in-platform reader, so users can
 * read it without leaving the app. Read-only (no LLM analysis); SSRF-checked.
 */
export async function readArticleAction(url: string): Promise<ReadArticleResult> {
  if (isUnsafeArticleUrl(url)) {
    return { ok: false, error: "That link isn't a public web address I can read." };
  }
  const extracted = await extractArticle(url);
  if (!extracted.ok) return { ok: false, error: extracted.error };
  return {
    ok: true,
    url: extracted.article.url,
    title: extracted.article.title,
    text: extracted.article.text,
    images: extracted.article.images,
  };
}
