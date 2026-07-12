/** Enterprise top-nav Lookup — personal research (not freemium `/lookup`). */
export const ENTERPRISE_LOOKUP_PATH = "/research";

export function enterpriseLookupHref(value: string): string {
  return `${ENTERPRISE_LOOKUP_PATH}?value=${encodeURIComponent(value.trim())}`;
}

export function enterpriseLookupSessionHref(sessionId: string): string {
  return `${ENTERPRISE_LOOKUP_PATH}?selected=${encodeURIComponent(sessionId)}`;
}

export function isEnterpriseLookupPath(pathname: string): boolean {
  return pathname === ENTERPRISE_LOOKUP_PATH || pathname.startsWith(`${ENTERPRISE_LOOKUP_PATH}/`);
}
