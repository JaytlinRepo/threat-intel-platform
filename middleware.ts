import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { passwordLoginEnabled } from "@/lib/auth/password-login-enabled";
import { checkLoginRateLimit } from "@/lib/auth/login-rate-limit";
import {
  LOOKUP_HOME_PATH,
  LOOKUP_VERIFY_ACCOUNT_PATH,
  isLookupPath,
  isLookupPublicPath,
  legacyIdeRedirectPath,
} from "@/lib/lookup-product";
import { LOOKUP_OAUTH_AUTHORIZE_PATH } from "@/lib/lookup/oauth/config";
import { PLATFORM_OAUTH_AUTHORIZE_PATH } from "@/lib/platform/oauth/config";
import { enterpriseUiAllowedForUser } from "@/lib/enterprise-app-enabled";
import { desktopDownloadsEnabled } from "@/lib/desktop/downloads-enabled";
import { applySecurityHeaders } from "@/lib/security/response-headers";
import { MFA_PATH, sessionNeedsInAppMfa } from "@/lib/auth/mfa-required";
import {
  requireSessionForSensitiveRoutes,
  strictDataSecurityEnabled,
} from "@/lib/security/production-hardening";

const PUBLIC_PREFIXES = [
  "/login",
  "/signup",
  "/auth",
  "/contact",
  "/review",
  "/docs",
  "/news",
  "/academy",
  "/product",
  "/pricing",
  "/design-system",
  "/legal",
  "/shared",
];

/** Enterprise UI only — excludes /legal (shared acceptance gate). */
const ENTERPRISE_UI_PREFIXES = [
  "/home",
  "/dashboards",
  "/workbench",
  "/intelligence",
  "/research",
  "/cases",
  "/disposition",
  "/audit",
  "/ops",
  "/profile",
] as const;

function isDownloadsPath(pathname: string): boolean {
  return pathname === "/downloads" || pathname.startsWith("/downloads/");
}

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  if (pathname.startsWith("/api/")) return true;
  // OAuth 2.0 discovery metadata (RFC 8414 / RFC 9728) must be reachable
  // unauthenticated so MCP clients can find the authorization server.
  if (pathname.startsWith("/.well-known/")) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (isLookupPublicPath(pathname)) return true;
  if (isDownloadsPath(pathname) && desktopDownloadsEnabled()) return true;
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isEnterpriseUiPath(pathname: string): boolean {
  return ENTERPRISE_UI_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isSensitiveApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/persistence/");
}

/**
 * The login callbackUrl is normally just the pathname. The OAuth consent screen
 * carries required query params (client_id, code_challenge, redirect_uri, state…)
 * that must survive the login round-trip. The raw query can't be a callbackUrl —
 * the embedded redirect_uri contains "://", which the open-redirect guard
 * (sanitizeAppCallbackUrl) rejects. So pack the whole query into one base64url
 * "req" param; the consent page unpacks it. Params are re-validated against the
 * registered client on render + approval, so an unsigned pack can't cause an
 * open redirect or token theft.
 *
 * Both the Lookup and Platform MCP consent screens use the same packing scheme;
 * their respective consent pages both decode `req`.
 */
function loginCallbackTarget(request: NextRequest): string {
  const { pathname, search } = request.nextUrl;
  const isOAuthConsentPath =
    pathname === LOOKUP_OAUTH_AUTHORIZE_PATH ||
    pathname === PLATFORM_OAUTH_AUTHORIZE_PATH;
  if (isOAuthConsentPath && search) {
    const raw = search.startsWith("?") ? search.slice(1) : search;
    const packed = btoa(raw)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    return `${pathname}?req=${packed}`;
  }
  return pathname;
}

function shouldEnforceAppAuth(): boolean {
  if (entraAuthConfigured()) return true;
  if (!getAuthSecret()) return false;
  // Password login available ⇒ protect app routes even if demo is still on.
  if (passwordLoginEnabled()) return true;
  return strictDataSecurityEnabled();
}

function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function withSecurityHeaders(request: NextRequest, response: NextResponse): NextResponse {
  return applySecurityHeaders(request, response);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host")?.split(":")[0]?.toLowerCase();

  if (host === "www.intellescope.io") {
    const redirectUrl = new URL(request.url);
    redirectUrl.hostname = "intellescope.io";
    return withSecurityHeaders(request, NextResponse.redirect(redirectUrl, 308));
  }

  // Desktop installers are not public on production unless explicitly opted in.
  if (isDownloadsPath(pathname) && !desktopDownloadsEnabled()) {
    return withSecurityHeaders(request, new NextResponse(null, { status: 404 }));
  }

  // Throttle credential / signup-login POSTs by IP before NextAuth runs.
  if (
    request.method === "POST" &&
    (pathname === "/api/auth/callback/credentials" ||
      pathname === "/api/auth/callback/signup-login" ||
      pathname === "/api/auth/callback/google-id-token" ||
      pathname === "/api/auth/signin/credentials" ||
      pathname === "/api/auth/signin/signup-login" ||
      pathname === "/api/auth/signin/google-id-token")
  ) {
    if (!checkLoginRateLimit({ ip: clientIp(request) })) {
      return withSecurityHeaders(
        request,
        NextResponse.json(
          { error: "Too many sign-in attempts. Try again in a few minutes." },
          { status: 429 }
        )
      );
    }
  }

  const legacyLookup = legacyIdeRedirectPath(pathname);
  if (legacyLookup) {
    const redirectUrl = new URL(legacyLookup, request.url);
    if (request.nextUrl.search) {
      const merged = new URLSearchParams(redirectUrl.searchParams);
      for (const [key, value] of request.nextUrl.searchParams) {
        merged.set(key, value);
      }
      redirectUrl.search = merged.toString();
    }
    return withSecurityHeaders(request, NextResponse.redirect(redirectUrl, 308));
  }

  if (pathname.startsWith("/ops") && process.env.OPS_CONSOLE_ENABLED !== "1") {
    return withSecurityHeaders(
      request,
      NextResponse.redirect(new URL(LOOKUP_HOME_PATH, request.url))
    );
  }

  if (requireSessionForSensitiveRoutes() && isSensitiveApiPath(pathname)) {
    const token = await getToken({ req: request, secret: getAuthSecret() });
    if (!token?.userId) {
      return withSecurityHeaders(
        request,
        NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      );
    }
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("x-search", request.nextUrl.search);

  const token = await getToken({ req: request, secret: getAuthSecret() });
  const productKind = token?.productKind as string | undefined;
  const emailVerified = token?.emailVerified as boolean | undefined;
  const sessionUserId = typeof token?.userId === "string" ? token.userId : null;

  // Production default: enterprise platform UI is closed. Demo seed personas
  // (Priya/Kira) may still enter when a flagged Lookup user switches into them.
  if (isEnterpriseUiPath(pathname) && !enterpriseUiAllowedForUser(sessionUserId)) {
    return withSecurityHeaders(
      request,
      NextResponse.redirect(new URL(LOOKUP_HOME_PATH, request.url))
    );
  }

  // Lookup tenants never use enterprise UI, even when it is enabled.
  if (token?.userId && productKind === "analyst_ide" && isEnterpriseUiPath(pathname)) {
    return withSecurityHeaders(
      request,
      NextResponse.redirect(new URL(LOOKUP_HOME_PATH, request.url))
    );
  }

  if (
    token?.userId &&
    productKind === "analyst_ide" &&
    isLookupPath(pathname) &&
    !isLookupPublicPath(pathname) &&
    !emailVerified &&
    !pathname.startsWith(LOOKUP_VERIFY_ACCOUNT_PATH) &&
    !pathname.startsWith("/lookup/verify-email")
  ) {
    const verify = new URL(LOOKUP_VERIFY_ACCOUNT_PATH, request.url);
    return withSecurityHeaders(request, NextResponse.redirect(verify));
  }

  if (shouldEnforceAppAuth() && !isPublicPath(pathname)) {
    if (!token?.userId) {
      const login = new URL("/login", request.url);
      login.searchParams.set("callbackUrl", loginCallbackTarget(request));
      return withSecurityHeaders(request, NextResponse.redirect(login));
    }
    if (
      sessionNeedsInAppMfa({
        userId: sessionUserId,
        mfaSatisfied: token.mfaSatisfied === true,
        productKind,
      })
    ) {
      return withSecurityHeaders(
        request,
        NextResponse.redirect(new URL(MFA_PATH, request.url))
      );
    }
    return withSecurityHeaders(
      request,
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  if (!entraAuthConfigured()) {
    return withSecurityHeaders(
      request,
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  if (isPublicPath(pathname)) {
    return withSecurityHeaders(
      request,
      NextResponse.next({ request: { headers: requestHeaders } })
    );
  }

  if (!token?.userId) {
    const login = new URL("/login", request.url);
    login.searchParams.set("callbackUrl", loginCallbackTarget(request));
    return withSecurityHeaders(request, NextResponse.redirect(login));
  }

  return withSecurityHeaders(
    request,
    NextResponse.next({ request: { headers: requestHeaders } })
  );
}

export const config = {
  matcher: [
    // Include /downloads/* installers so production can 404 them; other static
    // binaries stay out of middleware.
    "/downloads/:path*",
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp4|webm|vtt|mp3|dmg|exe|zip|AppImage)$).*)",
  ],
};
