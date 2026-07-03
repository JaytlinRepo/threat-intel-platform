/** Lookup product — individual-tier indicator research (separate from enterprise platform). */

import { BRAND_NAME, BRAND_WORDMARK } from "@/lib/brand";

export const LOOKUP_PRODUCT_NAME = "Lookup";

/** Header wordmark on Lookup surfaces — the company brand, not the product name. */
export const LOOKUP_WORDMARK = BRAND_WORDMARK;

export const LOOKUP_TAGLINE = `${BRAND_NAME} ${LOOKUP_PRODUCT_NAME}`;

export const LOOKUP_HOME_PATH = "/lookup";

export const LOOKUP_LOGIN_PATH = "/lookup/login";

export const LOOKUP_VERIFY_EMAIL_PATH = "/lookup/verify-email";

export const LOOKUP_ACCOUNT_PATH = "/lookup/account";

const LOOKUP_PUBLIC_PREFIXES = [
  LOOKUP_LOGIN_PATH,
  LOOKUP_VERIFY_EMAIL_PATH,
  `${LOOKUP_HOME_PATH}/signup`,
] as const;

export function isLookupPath(pathname: string): boolean {
  return pathname === LOOKUP_HOME_PATH || pathname.startsWith(`${LOOKUP_HOME_PATH}/`);
}

export function isLookupPublicPath(pathname: string): boolean {
  if (pathname === LOOKUP_HOME_PATH) return true;
  return LOOKUP_PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Map legacy /ide URLs to Lookup routes (signup stays on /signup). */
export function legacyIdeRedirectPath(pathname: string): string | null {
  if (pathname === "/ide" || pathname === "/ide/") return LOOKUP_HOME_PATH;
  if (!pathname.startsWith("/ide/")) return null;
  if (pathname === "/ide/signup" || pathname.startsWith("/ide/signup/")) return "/signup";
  return pathname.replace(/^\/ide/, LOOKUP_HOME_PATH);
}
