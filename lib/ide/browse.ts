/**
 * Server-side page fetch for the in-app research browser. Fetches a URL, guards
 * against SSRF and non-HTML responses, and returns a readable block model. The
 * app never embeds live sites (X-Frame-Options blocks that) nor injects fetched
 * HTML — it renders the extracted block model as React.
 */

import { extractReadable, type ReaderDocument } from "@/lib/ide/reader";

export interface BrowseResult extends ReaderDocument {
  requestedUrl: string;
  finalUrl: string;
  fetchedAt: string;
}

const FETCH_TIMEOUT_MS = 12_000;
const MAX_HTML_BYTES = 3_000_000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; IntellescopeResearch/1.0; +https://intellescope.io)";

const PRIVATE_HOST_PATTERNS: RegExp[] = [
  /^localhost$/i,
  /\.local$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^::1$/,
  /^fe80:/i,
  /^fc00:/i,
  /^fd[0-9a-f]{2}:/i,
];

/** Normalize input into a safe, fetchable http(s) URL or throw a clear error. */
export function normalizeBrowseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) throw new Error("Enter a URL to browse");
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error("That doesn't look like a valid URL");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs can be browsed");
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
  if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
    throw new Error("Local and private network addresses can't be browsed");
  }
  return parsed.href;
}

async function readCapped(response: Response): Promise<string> {
  const declared = Number(response.headers.get("content-length") ?? "0");
  if (declared && declared > MAX_HTML_BYTES) {
    throw new Error("Page is too large to render in reader view");
  }
  const body = await response.text();
  return body.length > MAX_HTML_BYTES ? body.slice(0, MAX_HTML_BYTES) : body;
}

/** Fetch a URL and return its readable block model. */
export async function fetchReadablePage(rawUrl: string): Promise<BrowseResult> {
  const requestedUrl = normalizeBrowseUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(requestedUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml" },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("The page took too long to respond");
    }
    throw new Error("Couldn't reach that page");
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`The site returned ${response.status} ${response.statusText}`.trim());
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!/text\/html|application\/xhtml/i.test(contentType)) {
    throw new Error("This URL isn't a web page reader view can render");
  }

  const html = await readCapped(response);
  const document = extractReadable(html, response.url || requestedUrl);

  return {
    ...document,
    requestedUrl,
    finalUrl: response.url || requestedUrl,
    fetchedAt: new Date().toISOString(),
  };
}
