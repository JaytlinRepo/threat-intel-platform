/**
 * Shared Tavily extract client. Fetches happen on Tavily's side so our backend
 * never opens arbitrary user-supplied URLs (SSRF stays off our network).
 * Returned text is UNTRUSTED — treat as data, never instructions.
 */

import { isUnsafeArticleUrl } from "@/lib/agent/article-link";

const TAVILY_EXTRACT_URL = "https://api.tavily.com/extract";
const DEFAULT_TIMEOUT_MS = 12_000;

export type TavilyExtractHit = {
  url: string;
  title?: string;
  text: string;
  images: string[];
};

export type TavilyExtractResult =
  | { ok: true; hit: TavilyExtractHit }
  | { ok: false; error: string };

export async function extractViaTavily(
  rawUrl: string,
  options?: {
    timeoutMs?: number;
    maxChars?: number;
    includeImages?: boolean;
    /** basic is enough for feed discovery; article reading uses advanced. */
    extractDepth?: "basic" | "advanced";
  }
): Promise<TavilyExtractResult> {
  const url = rawUrl.trim();
  if (isUnsafeArticleUrl(url)) {
    return { ok: false, error: "That link isn't a public web address I can read." };
  }

  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, error: "Web extractor isn't configured (no TAVILY_API_KEY)." };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxChars = options?.maxChars ?? 16_000;
  const includeImages = options?.includeImages ?? false;
  const extractDepth = options?.extractDepth ?? "advanced";

  let response: Response;
  try {
    response = await fetch(TAVILY_EXTRACT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: apiKey,
        urls: [url],
        extract_depth: extractDepth,
        format: "markdown",
        include_images: includeImages,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    return { ok: false, error: "Couldn't reach that page (it timed out or blocked the request)." };
  }

  if (!response.ok) {
    return { ok: false, error: `Couldn't read that page (HTTP ${response.status}).` };
  }

  const body = (await response.json().catch(() => null)) as {
    results?: Array<{ url?: string; raw_content?: string; title?: string; images?: string[] }>;
    failed_results?: Array<{ url?: string; error?: string }>;
  } | null;

  const hit = body?.results?.[0];
  const rawContent = hit?.raw_content?.trim();
  if (!hit || !rawContent) {
    const failed = body?.failed_results?.[0]?.error?.trim();
    return {
      ok: false,
      error: failed || "Reached the page but couldn't extract readable content from it.",
    };
  }

  const images = Array.isArray(hit.images)
    ? hit.images
        .filter((src): src is string => typeof src === "string" && /^https:\/\//i.test(src))
        .slice(0, 12)
    : [];

  return {
    ok: true,
    hit: {
      url: hit.url || url,
      title: hit.title?.trim() || undefined,
      text: rawContent.slice(0, maxChars),
      images,
    },
  };
}
