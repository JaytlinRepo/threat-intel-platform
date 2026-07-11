import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import {
  LOOKUP_HOME_PATH,
  LOOKUP_VERIFY_ACCOUNT_PATH,
  LOOKUP_VERIFY_EMAIL_PATH,
  isLookupPath,
  isLookupPublicPath,
  legacyIdeRedirectPath,
} from "@/lib/lookup-product";
import { applySecurityHeaders } from "@/lib/security/response-headers";
import {
  requireSessionForSensitiveRoutes,
  strictDataSecurityEnabled,
} from "@/lib/security/production-hardening";

const PUBLIC_PREFIXES = ["/login", "/signup", "/contact", "/design-system", "/legal"];

const ENTERPRISE_PREFIXES = [
  "/home",
  "/dashboards",
  "/workbench",
  "/intelligence",
  "/cases",
  "/disposition",
  "/audit",
  "/ops",
  "/profile",
];

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  if (pathname.startsWith("/api/")) return true;
  if (pathname.startsWith("/_next/")) return true;
  if (isLookupPublicPath(pathname)) return true;
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isEnterprisePath(pathname: string): boolean {
  return ENTERPRISE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isSensitiveApiPath(pathname: string): boolean {
  return pathname.startsWith("/api/persistence/");
}

function shouldEnforceAppAuth(): boolean {
  return entraAuthConfigured() || (Boolean(getAuthSecret()) && strictDataSecurityEnabled());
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
    return withSecurityHeaders(request, NextResponse.redirect(new URL("/home", request.url)));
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

  if (token?.userId && productKind === "analyst_ide" && isEnterprisePath(pathname)) {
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
    const verify = new URL(LOOKUP_VERIFY_EMAIL_PATH, request.url);
    return withSecurityHeaders(request, NextResponse.redirect(verify));
  }

  if (shouldEnforceAppAuth() && !isPublicPath(pathname)) {
    if (!token?.userId) {
      const login = new URL("/login", request.url);
      login.searchParams.set("callbackUrl", pathname);
      return withSecurityHeaders(request, NextResponse.redirect(login));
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
    login.searchParams.set("callbackUrl", pathname);
    return withSecurityHeaders(request, NextResponse.redirect(login));
  }

  return withSecurityHeaders(
    request,
    NextResponse.next({ request: { headers: requestHeaders } })
  );
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
