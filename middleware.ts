import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { entraAuthConfigured } from "@/lib/auth/entra-configured";
import { getAuthSecret } from "@/lib/auth/auth-secret";
import { applySecurityHeaders } from "@/lib/security/response-headers";
import {
  requireSessionForSensitiveRoutes,
  strictDataSecurityEnabled,
} from "@/lib/security/production-hardening";

const PUBLIC_PREFIXES = ["/login", "/design-system", "/legal"];

function isPublicPath(pathname: string): boolean {
  if (pathname === "/") return true;
  if (pathname.startsWith("/api/")) return true;
  if (pathname.startsWith("/_next/")) return true;
  return PUBLIC_PREFIXES.some(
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

  if (shouldEnforceAppAuth() && !isPublicPath(pathname)) {
    const token = await getToken({ req: request, secret: getAuthSecret() });
    if (!token?.userId) {
      const login = new URL("/login", request.url);
      login.searchParams.set("callbackUrl", pathname);
      return withSecurityHeaders(request, NextResponse.redirect(login));
    }
    return withSecurityHeaders(request, NextResponse.next());
  }

  if (!entraAuthConfigured()) {
    return withSecurityHeaders(request, NextResponse.next());
  }

  if (isPublicPath(pathname)) {
    return withSecurityHeaders(request, NextResponse.next());
  }

  const token = await getToken({
    req: request,
    secret: getAuthSecret(),
  });

  if (!token?.userId) {
    const login = new URL("/login", request.url);
    login.searchParams.set("callbackUrl", pathname);
    return withSecurityHeaders(request, NextResponse.redirect(login));
  }

  return withSecurityHeaders(request, NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
