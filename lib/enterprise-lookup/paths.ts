/** Enterprise top-nav Lookup — personal research (not freemium `/lookup`). */
export const ENTERPRISE_LOOKUP_PATH = "/research";

/** Active research session id in the URL (same shape as freemium Lookup). */
export const ENTERPRISE_LOOKUP_SESSION_PARAM = "session";

/** Legacy alias — prefer `session` to avoid colliding with workbench `?selected=`. */
export const ENTERPRISE_LOOKUP_SESSION_PARAM_LEGACY = "selected";

export function enterpriseLookupHref(value: string): string {
  return `${ENTERPRISE_LOOKUP_PATH}?value=${encodeURIComponent(value.trim())}`;
}

export function enterpriseLookupSessionHref(sessionId: string): string {
  return `${ENTERPRISE_LOOKUP_PATH}?${ENTERPRISE_LOOKUP_SESSION_PARAM}=${encodeURIComponent(sessionId)}`;
}

export function isEnterpriseLookupPath(pathname: string): boolean {
  return pathname === ENTERPRISE_LOOKUP_PATH || pathname.startsWith(`${ENTERPRISE_LOOKUP_PATH}/`);
}

export function enterpriseLookupSessionIdFromSearchParams(
  searchParams: { get(name: string): string | null }
): string | null {
  const fromSession = searchParams.get(ENTERPRISE_LOOKUP_SESSION_PARAM)?.trim();
  if (fromSession) return fromSession;
  return searchParams.get(ENTERPRISE_LOOKUP_SESSION_PARAM_LEGACY)?.trim() || null;
}

/** True when the browser is already on this research URL (avoids replace remount loops). */
export function isCurrentEnterpriseLookupHref(href: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const next = new URL(href, window.location.origin);
    if (next.pathname !== window.location.pathname) return false;
    const current = new URLSearchParams(window.location.search);
    const target = next.searchParams;
    if (current.toString() === target.toString()) return true;
    // Param-order-insensitive compare for the keys we care about.
    const keys = new Set([...current.keys(), ...target.keys()]);
    for (const key of keys) {
      if ((current.get(key) ?? "") !== (target.get(key) ?? "")) return false;
    }
    return true;
  } catch {
    return false;
  }
}
