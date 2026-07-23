import { NextResponse } from "next/server";
import { authenticateLookupApiRequest } from "@/lib/lookup/mcp/auth";
import { handleLookupMcpJsonRpc } from "@/lib/lookup/mcp/server";
import { LOOKUP_MCP_SERVER_INFO } from "@/lib/lookup/mcp/tools";
import { LOOKUP_ACCOUNT_API_PATH, buildLookupLoginUrl } from "@/lib/lookup-product";
import {
  resolveOAuthIssuer,
  protectedResourceMetadataUrl,
  OAUTH_AUTHORIZATION_SERVER_METADATA_PATH,
} from "@/lib/lookup/oauth/config";

export const maxDuration = 120;
export const runtime = "nodejs";

function withSessionHeader(response: NextResponse, sessionId?: string) {
  if (sessionId) response.headers.set("Mcp-Session-Id", sessionId);
  response.headers.set("MCP-Protocol-Version", "2025-06-18");
  return response;
}

/** Discovery for MCP clients that probe the endpoint (auth still required for tools). */
export async function GET(request: Request) {
  const issuer = resolveOAuthIssuer(request);
  return NextResponse.json({
    name: LOOKUP_MCP_SERVER_INFO.name,
    version: LOOKUP_MCP_SERVER_INFO.version,
    transport: "streamable-http",
    protocolVersion: "2025-06-18",
    documentation: "/docs/mcp",
    authorization: {
      type: "oauth2",
      required: true,
      description:
        "Connect via OAuth: point your MCP client at this URL and sign into your Lookup account when prompted — no token to copy. A verified account on Pro or Max is required, and daily usage limits still apply. Personal API tokens (Authorization: Bearer <token>) from Account → Connections → API & MCP also work.",
      // OAuth 2.0 discovery (RFC 8414 / RFC 9728) — the one-click path.
      resourceMetadata: protectedResourceMetadataUrl(request),
      authorizationServer: `${issuer}${OAUTH_AUTHORIZATION_SERVER_METADATA_PATH}`,
      // Personal-token fallback for manual setup.
      authorizeUrl: LOOKUP_ACCOUNT_API_PATH,
      signupUrl: "/signup",
      loginUrl: buildLookupLoginUrl(LOOKUP_ACCOUNT_API_PATH),
    },
  });
}

export async function POST(request: Request) {
  const auth = await authenticateLookupApiRequest(request);
  if (auth.kind === "response") return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32700, message: "Parse error" },
      },
      { status: 400 }
    );
  }

  const existingSessionId = request.headers.get("mcp-session-id");
  const handled = await handleLookupMcpJsonRpc(
    auth.actor,
    body,
    existingSessionId
  );

  if (handled.kind === "empty") {
    return withSessionHeader(
      new NextResponse(null, { status: handled.status }),
      handled.sessionId
    );
  }

  return withSessionHeader(
    NextResponse.json(handled.body, { status: handled.status }),
    handled.sessionId
  );
}
