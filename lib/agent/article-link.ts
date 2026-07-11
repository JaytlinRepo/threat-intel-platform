/**
 * Detect when a user drops an article link into the agent so it can fetch and
 * analyze the page (summary + IOC extraction) rather than treating the URL as
 * an indicator to score. Pure/client-safe — the fetch itself happens server
 * side via Tavily extract (see lib/server/article-extract.ts).
 */

const URL_IN_TEXT_RE = /https?:\/\/[^\s"'<>)\]}]+/i;

/** Explicit "score / look up this URL as an indicator" — keep the IOC path. */
const INDICATOR_INTENT_RE =
  /\b(look\s?up|scan|score|reputation|is\s+(this|it|that)\s+(url\s+)?(malicious|safe|bad|dangerous)|threat\s?score|check\s+(this|the)\s+url)\b/i;

export interface ArticleLinkRequest {
  url: string;
  /** The user's words around the link, or a default instruction. */
  instruction: string;
  /** URL has a path/query — offer "look it up as an indicator" as a secondary action. */
  iocLike: boolean;
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Block non-public / SSRF-risky targets even before Tavily fetches them. */
export function isUnsafeArticleUrl(value: string): boolean {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return true;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return true;

  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    return true;
  }
  if (host === "::1" || host === "0.0.0.0") return true;
  if (
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return true;
  }
  // Bare hostname with no dot (e.g. an intranet name) — not a public article.
  if (!host.includes(".")) return true;
  return false;
}

function urlHasPathOrQuery(value: string): boolean {
  try {
    const u = new URL(value);
    return (Boolean(u.pathname) && u.pathname !== "/") || Boolean(u.search);
  } catch {
    return false;
  }
}

/**
 * Returns the article-read request when the message carries a URL that isn't an
 * explicit indicator-scoring ask; null otherwise (normal agent handling).
 */
export function detectArticleLinkRequest(question: string): ArticleLinkRequest | null {
  const match = question.match(URL_IN_TEXT_RE);
  if (!match) return null;

  const url = match[0].replace(/[.,;:!?'")\]}]+$/, "");
  if (!isHttpUrl(url) || isUnsafeArticleUrl(url)) return null;

  const rest = question.replace(match[0], "").trim();
  // "look up / score this URL" is an indicator ask — let the IOC path own it.
  if (INDICATOR_INTENT_RE.test(rest)) return null;

  return {
    url,
    instruction:
      rest.length > 0 ? rest : "Read this article and give me the threat-intel takeaways.",
    iocLike: urlHasPathOrQuery(url),
  };
}

/** Short host label for action buttons ("look up example.com"). */
export function articleUrlHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
