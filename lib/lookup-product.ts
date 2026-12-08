/** Lookup product — individual-tier indicator research (separate from enterprise platform). */

import { BRAND_NAME, BRAND_WORDMARK } from "@/lib/brand";
import {
  isSafeRelativeCallbackPath,
  sanitizeAppCallbackUrl,
} from "@/lib/auth/safe-callback-url";
import { enterpriseAppEnabled, enterpriseUiAllowedForUser } from "@/lib/enterprise-app-enabled";

export const LOOKUP_PRODUCT_NAME = "Lookup";

/** Header wordmark on Lookup surfaces — the company brand, not the product name. */
export const LOOKUP_WORDMARK = BRAND_WORDMARK;

export const LOOKUP_TAGLINE = `${BRAND_NAME} ${LOOKUP_PRODUCT_NAME}`;

export const LOOKUP_HOME_PATH = "/lookup";

/** Canonical sign-in — use {@link buildLookupLoginUrl} when returning to Lookup after auth. */
export const LOOKUP_LOGIN_PATH = "/login";

export const LOOKUP_VERIFY_ACCOUNT_PATH = "/lookup/verify-account";

export const LOOKUP_ACCOUNT_PATH = "/lookup/account";
export const LOOKUP_ACCOUNT_USAGE_PATH = "/lookup/account/usage";
export const LOOKUP_ACCOUNT_SETTINGS_PATH = "/lookup/account/settings";
export const LOOKUP_ACCOUNT_CONNECTIONS_PATH = "/lookup/account/connections";
/** API tokens + remote MCP auth — Directory sub-tab under Connections. */
export const LOOKUP_ACCOUNT_API_PATH = `${LOOKUP_ACCOUNT_CONNECTIONS_PATH}?section=api`;
export const LOOKUP_ACCOUNT_SUPPORT_PATH = "/lookup/account/support";
export const LOOKUP_ACCOUNT_PRIVACY_PATH = "/lookup/account/privacy";
export const LOOKUP_ACCOUNT_LEGAL_PATH = "/lookup/account/legal";
export const LOOKUP_BILLING_PAY_PATH = "/lookup/billing/pay";

/** On-site Payment Element page for a paid plan. */
export function lookupBillingPayPath(
  plan: string,
  interval: "monthly" | "annual" = "monthly"
): string {
  const params = new URLSearchParams({
    plan,
    interval: interval === "annual" ? "annual" : "monthly",
  });
  return `${LOOKUP_BILLING_PAY_PATH}?${params.toString()}`;
}

export function buildLookupLoginUrl(
  callbackUrl: string = LOOKUP_HOME_PATH,
  options?: { reauth?: boolean; signedOut?: boolean }
): string {
  const params = new URLSearchParams({ callbackUrl });
  if (options?.reauth) params.set("reauth", "1");
  if (options?.signedOut) params.set("signedOut", "1");
  return `/login?${params.toString()}`;
}

export function isLookupCallbackUrl(callbackUrl: string): boolean {
  if (!isSafeRelativeCallbackPath(callbackUrl)) return false;
  const path = callbackUrl.split("?")[0] ?? callbackUrl;
  return path === LOOKUP_HOME_PATH || path.startsWith(`${LOOKUP_HOME_PATH}/`);
}

/** Marketing / docs / news — signed-in users may stay here instead of bouncing to Lookup. */
const PUBLIC_SITE_PREFIXES = [
  "/news",
  "/academy",
  "/docs",
  "/pricing",
  "/contact",
  "/product",
  "/legal",
  "/review",
] as const;

export function isPublicSitePath(callbackUrl: string): boolean {
  if (!isSafeRelativeCallbackPath(callbackUrl)) return false;
  const path = callbackUrl.split("?")[0] ?? callbackUrl;
  if (path === "/") return true;
  return PUBLIC_SITE_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

const ENTERPRISE_HOME_PATH = "/home";

const ENTERPRISE_APP_PREFIXES = [
  "/home",
  "/dashboards",
  "/workbench",
  "/intelligence",
  "/cases",
  "/disposition",
  "/audit",
  "/ops",
  "/profile",
  "/legal",
] as const;

export function isEnterpriseAppPath(pathname: string): boolean {
  const path = pathname.split("?")[0] ?? pathname;
  return ENTERPRISE_APP_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
}

export type ProductKind = "analyst_ide" | "enterprise";

/**
 * After sign-in, send Lookup tenants to /lookup (or a Lookup callback) and
 * enterprise tenants to the platform. Returns null when productKind is unknown
 * so callers do not invent a surface.
 */
function postLoginDestination(
  callbackUrl: string | null | undefined,
  fallback: string
): string {
  const callback = sanitizeAppCallbackUrl(callbackUrl, fallback);
  if (isLookupCallbackUrl(callback) || isPublicSitePath(callback)) return callback;
  return fallback;
}

export function resolvePostLoginPath(
  callbackUrl: string | null | undefined,
  productKind: string | null | undefined,
  userId?: string | null
): string | null {
  // Enterprise UI is closed unless ENTERPRISE_APP_ENABLED=1 — except demo
  // seed personas switched in by a flagged Lookup tester.
  if (!enterpriseAppEnabled() && !enterpriseUiAllowedForUser(userId)) {
    if (productKind === "analyst_ide" || productKind === "enterprise") {
      return postLoginDestination(callbackUrl, LOOKUP_HOME_PATH);
    }
    return null;
  }

  if (productKind === "analyst_ide") {
    return postLoginDestination(callbackUrl, LOOKUP_HOME_PATH);
  }
  if (productKind === "enterprise") {
    const callback = sanitizeAppCallbackUrl(callbackUrl, ENTERPRISE_HOME_PATH);
    if (isPublicSitePath(callback)) return callback;
    if (isLookupCallbackUrl(callback)) return ENTERPRISE_HOME_PATH;
    if (isEnterpriseAppPath(callback)) return callback;
    return ENTERPRISE_HOME_PATH;
  }
  return null;
}

/** Public, no-login shared report permalinks. */
export const LOOKUP_SHARED_PATH = `${LOOKUP_HOME_PATH}/shared`;

const LOOKUP_PUBLIC_PREFIXES = [
  LOOKUP_VERIFY_ACCOUNT_PATH,
  "/lookup/verify-email",
  `${LOOKUP_HOME_PATH}/signup`,
  LOOKUP_SHARED_PATH,
] as const;

export function isLookupPath(pathname: string): boolean {
  return pathname === LOOKUP_HOME_PATH || pathname.startsWith(`${LOOKUP_HOME_PATH}/`);
}

export function isLookupPublicPath(pathname: string): boolean {
  return LOOKUP_PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

/** Map legacy /ide and /lookup/login URLs to canonical routes. */
export function legacyIdeRedirectPath(pathname: string): string | null {
  if (pathname === "/lookup/login" || pathname.startsWith("/lookup/login/")) {
    return buildLookupLoginUrl();
  }
  if (pathname === "/ide" || pathname === "/ide/") return LOOKUP_HOME_PATH;
  if (!pathname.startsWith("/ide/")) return null;
  if (pathname === "/ide/signup" || pathname.startsWith("/ide/signup/")) return "/signup";
  if (pathname === "/ide/login" || pathname.startsWith("/ide/login/")) {
    return buildLookupLoginUrl();
  }
  return pathname.replace(/^\/ide/, LOOKUP_HOME_PATH);
}
