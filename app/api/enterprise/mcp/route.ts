import { NextResponse } from "next/server";
import { authenticatePlatformApiRequest } from "@/lib/platform/mcp/auth";
import { handlePlatformMcpJsonRpc } from "@/lib/platform/mcp/server";
import { PLATFORM_MCP_SERVER_INFO } from "@/lib/platform/mcp/tools";

export const maxDuration = 120;
export const runtime = "nodejs";

function withSessionHeader(response: NextResponse, sessionId?: string) {
  if (sessionId) response.headers.set("Mcp-Session-Id", sessionId);
  response.headers.set("MCP-Protocol-Version", "2025-06-18");
  return response;
}

/**
 * Discovery for MCP clients that probe the endpoint (auth still required for
 * tools). The Platform MCP authenticates with a personal API token — it is a
 * different access path from the Lookup MCP's OAuth consent flow, and a Lookup
 * token is rejected here.
 */
export async function GET() {
  return NextResponse.json({
    name: PLATFORM_MCP_SERVER_INFO.name,
    version: PLATFORM_MCP_SERVER_INFO.version,
    transport: "streamable-http",
    protocolVersion: "2025-06-18",
    documentation: "/docs/mcp",
    authorization: {
      type: "bearer",
      required: true,
      description:
        "Send Authorization: Bearer <token> using an MCP token minted from your platform workspace (Profile → Integrations → MCP). An enterprise platform account is required. MCP and REST API tokens are separate — a REST API token (or a Lookup token) will be rejected here.",
    },
  });
}

export async function POST(request: Request) {
  const auth = await authenticatePlatformApiRequest(request);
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
  const handled = await handlePlatformMcpJsonRpc(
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
