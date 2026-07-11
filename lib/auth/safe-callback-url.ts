/**
 * Same-origin relative callback paths only — blocks open redirects via
 * `//evil`, absolute URLs, and backslash tricks.
 */

export function isSafeRelativeCallbackPath(callbackUrl: string): boolean {
  const raw = callbackUrl.trim();
  if (!raw.startsWith("/")) return false;
  if (raw.startsWith("//")) return false;
  if (raw.includes("://")) return false;
  if (raw.includes("\\")) return false;
  if (raw.includes("@")) return false;
  // Disallow encoded slash tricks that some parsers treat as authority.
  if (/%2f/i.test(raw.slice(0, 8))) return false;
  return true;
}

export function sanitizeAppCallbackUrl(
  callbackUrl: string | null | undefined,
  fallback: string
): string {
  const raw = callbackUrl?.trim();
  if (!raw) return fallback;
  return isSafeRelativeCallbackPath(raw) ? raw : fallback;
}
