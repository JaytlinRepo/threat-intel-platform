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
import { isPrivateOrReservedIp } from "@/lib/ip-classification";

const DEFAULT_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

/** True only for IANA-allocated global-unicast IPv6 (2000::/3). */
function isGlobalUnicastIpv6(ip: string): boolean {
  const firstGroup = ip.split("%")[0]?.split(":")[0];
  if (!firstGroup) return false; // leading "::" — loopback, unspecified, or IPv4-mapped
  const value = Number.parseInt(firstGroup, 16);
  return Number.isFinite(value) && value >= 0x2000 && value <= 0x3fff;
}

/**
 * SSRF address gate. IPv4 uses the shared reserved-range classifier; IPv6 is
 * allow-listed to global unicast, because `isPrivateOrReservedIp` only inspects
 * `fc`/`fd`/`fe80` prefixes and returns false for every other IPv6 form. Without
 * this, loopback (`::1`), unspecified (`::`), and IPv4-mapped literals such as
 * `::ffff:169.254.169.254` (cloud metadata) pass the guard and are fetched.
 */
export function isBlockedFetchIp(ip: string): boolean {
  const host = ip.trim().replace(/^\[|\]$/g, "").toLowerCase();
  if (isIP(host) === 6) return !isGlobalUnicastIpv6(host);
  return isPrivateOrReservedIp(host);
}

async function assertHostnameResolvesPublic(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (isIP(host)) {
    if (isBlockedFetchIp(host)) {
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
  if (addresses.some((address) => isBlockedFetchIp(address))) {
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
