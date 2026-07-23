import { NextResponse } from "next/server";
import { buildAuthorizationServerMetadata } from "@/lib/lookup/oauth/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** RFC 8414 — OAuth 2.0 Authorization Server Metadata for Lookup MCP OAuth. */
export async function GET(request: Request) {
  const response = NextResponse.json(buildAuthorizationServerMetadata(request));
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
