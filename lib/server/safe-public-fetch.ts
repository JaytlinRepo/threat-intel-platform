/**
 * Fetch public http(s) URLs with SSRF controls beyond string hostname checks:
 * DNS-resolve the host, reject private/link-local/metadata addresses, and
 * follow redirects manually while re-validating each hop.
 *
 * Server-only — do not import from client components (use Node DNS).
 */

import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isUnsafeArticleUrl } from "@/lib/agent/article-link";

const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (normalized === "::1" || normalized === "0.0.0.0") return true;
  if (normalized.includes(":")) {
    // IPv6 unique-local / link-local
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe80")) return true;
    return false;
  }
  if (
    /^127\./.test(normalized) ||
    /^10\./.test(normalized) ||
    /^192\.168\./.test(normalized) ||
    /^169\.254\./.test(normalized) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(normalized) ||
    /^0\./.test(normalized) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(normalized)
  ) {
    return true;
  }
  return false;
}

async function assertHostnameResolvesPublic(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("That URL is not allowed.");
    }
    return;
  }

  let addresses: string[];
  try {
    const result = await dnsLookup(host, { all: true, verbatim: true });
    addresses = result.map((row) => row.address);
  } catch {
    throw new Error("Could not resolve that host.");
  }
  if (addresses.length === 0) {
    throw new Error("Could not resolve that host.");
  }
  if (addresses.some((address) => isPrivateOrReservedIp(address))) {
    throw new Error("That URL is not allowed.");
  }
}

async function assertPublicUrl(raw: string): Promise<URL> {
  if (isUnsafeArticleUrl(raw)) {
    throw new Error("That URL is not allowed.");
  }
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("That URL is not allowed.");
  }
  await assertHostnameResolvesPublic(url.hostname);
  return url;
}

export type SafePublicFetchResult = {
  finalUrl: string;
  status: number;
  contentType: string | null;
  body: string;
};

/**
 * GET a public URL. Rejects private DNS targets and private redirect targets.
 * `fetchImpl` is injectable for tests.
 */
export async function safePublicGet(input: {
  url: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  fetchImpl?: typeof fetch;
}): Promise<SafePublicFetchResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = input.maxBytes ?? 1_500_000;
  /** Injected fetch is for tests — keep string SSRF checks, skip live DNS. */
  const checkDns = input.fetchImpl == null;

  let current = checkDns
    ? await assertPublicUrl(input.url)
    : (() => {
        if (isUnsafeArticleUrl(input.url)) throw new Error("That URL is not allowed.");
        return new URL(input.url);
      })();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetchImpl(current.toString(), {
      method: "GET",
      headers: input.headers,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error(`Redirect missing Location (${response.status})`);
      const next = new URL(location, current);
      current = checkDns
        ? await assertPublicUrl(next.toString())
        : (() => {
            if (isUnsafeArticleUrl(next.toString())) throw new Error("That URL is not allowed.");
            return next;
          })();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Fetch failed (${response.status})`);
    }

    const finalUrl = response.url && response.url.length > 0 ? response.url : current.toString();
    if (isUnsafeArticleUrl(finalUrl)) {
      throw new Error("That URL is not allowed.");
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maxBytes) {
      throw new Error("Response is too large.");
    }
    const body = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
    return {
      finalUrl,
      status: response.status,
      contentType: response.headers.get("content-type"),
      body,
    };
  }

  throw new Error("Too many redirects.");
}
