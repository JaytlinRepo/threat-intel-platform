import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { createOAuthClient } from "@/lib/persistence/repositories/oauth";
import { hashOAuthToken } from "@/lib/api/api-key-crypto";
import { checkApiRateLimit } from "@/lib/api/rate-limit";
import { LOOKUP_OAUTH_SCOPE } from "@/lib/lookup/oauth/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

function jsonError(code: string, description: string, status: number) {
  return NextResponse.json(
    { error: code, error_description: description },
    { status, headers: CORS }
  );
}

/** A redirect URI is acceptable when it is https, or http on loopback (dev). */
function isAllowedRedirectUri(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol === "https:") return true;
  if (
    url.protocol === "http:" &&
    (url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]")
  ) {
    return true;
  }
  // Custom app schemes (e.g. Claude Desktop deep links) are allowed.
  if (url.protocol !== "http:" && url.protocol !== "https:") return true;
  return false;
}

/** RFC 7591 §3.1 — Dynamic Client Registration. Open (no auth) + rate-limited. */
export async function POST(request: Request) {
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";
  if (!checkApiRateLimit(`oauth-dcr:${ip}`)) {
    return jsonError("temporarily_unavailable", "Rate limit exceeded", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("invalid_client_metadata", "Body must be JSON", 400);
  }

  const redirectUris = Array.isArray(body.redirect_uris)
    ? (body.redirect_uris.filter((u) => typeof u === "string") as string[])
    : [];
  if (redirectUris.length === 0) {
    return jsonError(
      "invalid_redirect_uri",
      "At least one redirect_uri is required",
      400
    );
  }
  if (redirectUris.length > 10 || !redirectUris.every(isAllowedRedirectUri)) {
    return jsonError(
      "invalid_redirect_uri",
      "redirect_uris must be https, http on loopback, or a custom scheme",
      400
    );
  }

  const requestedAuthMethod =
    typeof body.token_endpoint_auth_method === "string"
      ? body.token_endpoint_auth_method
      : "none";
  const tokenEndpointAuthMethod =
    requestedAuthMethod === "client_secret_post" ||
    requestedAuthMethod === "client_secret_basic"
      ? "client_secret_post"
      : "none";

  const clientName =
    typeof body.client_name === "string" ? body.client_name.slice(0, 200) : null;

  const grantTypes = ["authorization_code", "refresh_token"];
  const responseTypes = ["code"];

  const clientId = `lcl_${randomBytes(16).toString("hex")}`;
  let clientSecret: string | null = null;
  let clientSecretHash: string | null = null;
  if (tokenEndpointAuthMethod === "client_secret_post") {
    clientSecret = `lcs_${randomBytes(24).toString("hex")}`;
    clientSecretHash = hashOAuthToken(clientSecret);
  }

  await createOAuthClient({
    clientId,
    clientSecretHash,
    clientName,
    redirectUris,
    grantTypes,
    responseTypes,
    scope: LOOKUP_OAUTH_SCOPE,
    tokenEndpointAuthMethod,
  });

  return NextResponse.json(
    {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret } : {}),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: clientName ?? undefined,
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      scope: LOOKUP_OAUTH_SCOPE,
    },
    { status: 201, headers: CORS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}
