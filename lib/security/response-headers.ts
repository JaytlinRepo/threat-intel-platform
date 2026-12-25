import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isPublicShareImagePath } from "@/lib/share/share-urls";
import { fedrampModeEnabled } from "./fedramp-mode";

function isHttpsRequest(request: NextRequest): boolean {
  if (request.nextUrl.protocol === "https:") return true;
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded?.split(",")[0]?.trim() === "https";
}

function contentSecurityPolicy(strict: boolean): string {
  // accounts.google.com — Google Identity Services (in-app Lookup sign-in modal)
  const googleGsi = "https://accounts.google.com";
  const base = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self' https:",
    `frame-src ${googleGsi}`,
  ];
  if (strict) {
    base.push(
      `script-src 'self' 'unsafe-inline' ${googleGsi}`,
      "style-src 'self' 'unsafe-inline'"
    );
  } else {
    base.push(
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${googleGsi}`,
      "style-src 'self' 'unsafe-inline'"
    );
  }
  return base.join("; ");
}

/** Baseline + FedRAMP-oriented HTTP response headers (SC-8, SC-23). */
export function applySecurityHeaders(
  request: NextRequest,
  response: NextResponse
): NextResponse {
  const strict = fedrampModeEnabled();

  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()"
  );
  response.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  response.headers.set(
    "Cross-Origin-Resource-Policy",
    isPublicShareImagePath(request.nextUrl.pathname) ? "cross-origin" : "same-site"
  );

  if (isHttpsRequest(request)) {
    response.headers.set(
      "Strict-Transport-Security",
      strict ? "max-age=31536000; includeSubDomains; preload" : "max-age=31536000; includeSubDomains"
    );
    response.headers.set("Content-Security-Policy", contentSecurityPolicy(strict));
  }

  return response;
}
