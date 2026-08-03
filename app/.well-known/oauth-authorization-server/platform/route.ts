import { NextResponse } from "next/server";
import { buildPlatformAuthorizationServerMetadata } from "@/lib/platform/oauth/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RFC 8414 — OAuth 2.0 Authorization Server Metadata for the Platform MCP OAuth
 * issuer (`<origin>/platform`). Served at the path-inserted well-known location
 * so it is distinct from the Lookup AS document at the root. The token,
 * registration, and revocation endpoints it advertises are the shared,
 * scope-agnostic Lookup OAuth endpoints; only the authorization endpoint is
 * platform-specific (the enterprise consent screen).
 */
export async function GET(request: Request) {
  const response = NextResponse.json(
    buildPlatformAuthorizationServerMetadata(request)
  );
  response.headers.set("Access-Control-Allow-Origin", "*");
  response.headers.set("Cache-Control", "public, max-age=3600");
  return response;
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "*",
    },
  });
}
