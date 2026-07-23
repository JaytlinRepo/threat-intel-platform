import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { hashOAuthToken } from "@/lib/api/api-key-crypto";
import { checkApiRateLimit } from "@/lib/api/rate-limit";
import {
  OAuthError,
  exchangeAuthorizationCode,
  refreshAccessToken,
  loadClient,
} from "@/lib/lookup/oauth/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
} as const;

function tokenError(code: string, description: string, status = 400) {
  return NextResponse.json(
    { error: code, error_description: description },
    {
      status,
      headers: { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache" },
    }
  );
}

function tokenOk(body: unknown) {
  return NextResponse.json(body, {
    status: 200,
    headers: { ...CORS, "Cache-Control": "no-store", Pragma: "no-cache" },
  });
}

function hashesEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

async function parseForm(request: Request): Promise<URLSearchParams> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return new URLSearchParams(await request.text());
  }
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
 * Confirm the client exists and — for confidential clients — that the presented
 * secret matches. Public (PKCE) clients authenticate with the code_verifier, so
 * no secret is required. Returns an OAuthError to surface to the caller.
 */
async function authenticateClient(
  clientId: string,
  clientSecret: string | null
) {
  const client = await loadClient(clientId);
  if (!client) throw new OAuthError("invalid_client", "Unknown client", 401);

  if (client.tokenEndpointAuthMethod === "client_secret_post") {
    if (!clientSecret || !client.clientSecretHash) {
      throw new OAuthError("invalid_client", "Client secret required", 401);
    }
    if (!hashesEqual(hashOAuthToken(clientSecret), client.clientSecretHash)) {
      throw new OAuthError("invalid_client", "Bad client secret", 401);
    }
  }
  return client;
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (!checkApiRateLimit(`oauth-token:${ip}`)) {
    return tokenError("temporarily_unavailable", "Rate limit exceeded", 429);
  }

  const form = await parseForm(request);
  const grantType = form.get("grant_type");
  const clientId = form.get("client_id");
  const clientSecret = form.get("client_secret");

  if (!clientId) {
    return tokenError("invalid_request", "client_id is required");
  }

  try {
    await authenticateClient(clientId, clientSecret);

    if (grantType === "authorization_code") {
      const code = form.get("code");
      const redirectUri = form.get("redirect_uri");
      const codeVerifier = form.get("code_verifier");
      if (!code || !redirectUri || !codeVerifier) {
        return tokenError(
          "invalid_request",
          "code, redirect_uri, and code_verifier are required"
        );
      }
      const tokens = await exchangeAuthorizationCode({
        code,
        clientId,
        redirectUri,
        codeVerifier,
      });
      return tokenOk(tokens);
    }

    if (grantType === "refresh_token") {
      const refreshToken = form.get("refresh_token");
      if (!refreshToken) {
        return tokenError("invalid_request", "refresh_token is required");
      }
      const tokens = await refreshAccessToken({ refreshToken, clientId });
      return tokenOk(tokens);
    }

    return tokenError("unsupported_grant_type", `Unsupported: ${grantType}`);
  } catch (err) {
    if (err instanceof OAuthError) {
      return tokenError(err.code, err.description, err.status);
    }
    return tokenError("server_error", "Token exchange failed", 500);
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
