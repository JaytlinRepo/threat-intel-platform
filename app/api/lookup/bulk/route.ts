import { NextResponse } from "next/server";
import { authenticateLookupApiRequest } from "@/lib/lookup/mcp/auth";
import { parseLookupBulkHttpRequest } from "@/lib/lookup/http/bulk-request";
import { lookupBulkHttpError } from "@/lib/lookup/http/bulk-error";
import { runRemoteBulkLookup } from "@/lib/lookup/bulk-remote";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";
import {
  LOOKUP_ACCOUNT_API_PATH,
  buildLookupLoginUrl,
} from "@/lib/lookup-product";

export const maxDuration = 120;
export const runtime = "nodejs";

/** Discovery for scripts that probe the endpoint (auth still required to run). */
export async function GET() {
  return NextResponse.json({
    name: "intellescope-lookup-bulk",
    method: "POST",
    path: "/api/lookup/bulk",
    maxSize: BULK_LOOKUP_MAX_SIZE,
    persisted: false,
    documentation: "/docs/mcp#mcp-http-bulk",
    accept: [
      "application/json",
      "text/plain",
      "text/csv",
      "multipart/form-data",
    ],
    authorization: {
      type: "bearer",
      required: true,
      description:
        "Same Lookup personal API token as MCP (Authorization: Bearer pk_live_…). Analyst plan required. Results are not saved.",
      authorizeUrl: LOOKUP_ACCOUNT_API_PATH,
      loginUrl: buildLookupLoginUrl(LOOKUP_ACCOUNT_API_PATH),
    },
  });
}

export async function POST(request: Request) {
  const auth = await authenticateLookupApiRequest(request);
  if (auth.kind === "response") return auth.response;

  const parsed = await parseLookupBulkHttpRequest(request);
  if (!parsed.ok) {
    return NextResponse.json(
      { error: { code: "bad_request", message: parsed.error } },
      { status: 400 }
    );
  }

  try {
    const payload = await runRemoteBulkLookup(
      auth.actor,
      parsed.values,
      parsed.exportFormat
    );
    return NextResponse.json(payload);
  } catch (error) {
    return lookupBulkHttpError(error);
  }
}
