import { NextResponse } from "next/server";
import { checkApiRateLimit } from "@/lib/api/rate-limit";
import { revokeToken } from "@/lib/lookup/oauth/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
} as const;

async function parseForm(request: Request): Promise<URLSearchParams> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const json = (await request.json()) as Record<string, unknown>;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === "string") params.set(k, v);
    }
    return params;
  }
  return new URLSearchParams(await request.text());
}

/**
 * RFC 7009 — token revocation. Always returns 200 (never reveals whether the
 * token existed). Accepts access or refresh tokens.
 */
export async function POST(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (!checkApiRateLimit(`oauth-revoke:${ip}`)) {
    return new NextResponse(null, { status: 429, headers: CORS });
  }

  const form = await parseForm(request);
  const token = form.get("token");
  if (token) {
    try {
      await revokeToken(token);
    } catch {
      // RFC 7009: revocation failures are not surfaced to the client.
    }
  }

  return new NextResponse(null, { status: 200, headers: CORS });
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
