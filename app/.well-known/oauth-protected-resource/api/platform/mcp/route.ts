import { NextResponse } from "next/server";
import { buildPlatformProtectedResourceMetadata } from "@/lib/platform/oauth/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * RFC 9728 — OAuth 2.0 Protected Resource Metadata for the Platform MCP endpoint.
 * Path-scoped variant (per-resource) so it is distinct from the Lookup MCP's
 * root protected-resource document. Points at the path-based platform issuer.
 */
export async function GET(request: Request) {
  const response = NextResponse.json(
    buildPlatformProtectedResourceMetadata(request)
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
