import type { McpToolDef } from "@/lib/server/mcp/types";
import type { LookupActor } from "@/lib/ide/lookup-ops";
import {
  performGenerateLookupReport,
  performGetLookupSession,
  performLookup,
  performLookupHistory,
  performSuggestLookup,
} from "@/lib/ide/lookup-ops";
import type { IndicatorType, Sensitivity } from "@/lib/types";
import { toLookupMcpHistory, toLookupMcpReport, toLookupMcpSession } from "./dto";

export const LOOKUP_MCP_SERVER_INFO = {
  name: "intellescope-lookup",
  version: "1.0.0",
} as const;

export const LOOKUP_MCP_PROTOCOL_VERSION = "2025-06-18";

const INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
  "email",
];

const SENSITIVITIES: Sensitivity[] = [
  "TLP:CLEAR",
  "TLP:GREEN",
  "TLP:AMBER",
  "TLP:AMBER+STRICT",
  "TLP:RED",
];

export const LOOKUP_MCP_TOOLS: McpToolDef[] = [
  {
    name: "lookup_indicator",
    description:
      "Research an IP, domain, URL, hash, or email with vendor enrichment and a transparent score. Counts against Lookup daily usage.",
    inputSchema: {
      type: "object",
      properties: {
        value: {
          type: "string",
          description: "Indicator value to research",
        },
        type: {
          type: "string",
          enum: INDICATOR_TYPES,
          description: "Optional type override when auto-detect is ambiguous",
        },
        refresh: {
          type: "boolean",
          description:
            "Re-query vendors for an existing session (uses manual refresh quota)",
        },
      },
      required: ["value"],
    },
  },
  {
    name: "get_lookup_session",
    description: "Fetch a prior Lookup session by id, including score and claims.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", description: "Lookup session id" },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "list_lookup_history",
    description: "List recent Lookup sessions for the authenticated account.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_lookup_report",
    description:
      "Generate a structured Lookup report for a session. Counts against the report quota.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string" },
        tlp: {
          type: "string",
          enum: SENSITIVITIES,
          description: "Optional TLP marking for the report",
        },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "suggest_indicators",
    description:
      "Typeahead suggestions from personal history and enrichment cache. Does not bill usage.",
    inputSchema: {
      type: "object",
      properties: {
        prefix: { type: "string", description: "Partial indicator value" },
      },
      required: ["prefix"],
    },
  },
];

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textResult(payload: unknown, isError = false) {
  return {
    content: [
      {
        type: "text" as const,
        text: typeof payload === "string" ? payload : JSON.stringify(payload, null, 2),
      },
    ],
    isError,
  };
}

async function ensureBriefStub(): Promise<null> {
  // MCP reports skip live LLM brief generation; structured enrichment still ships.
  return null;
}

export async function callLookupMcpTool(
  actor: LookupActor,
  name: string,
  argsUnknown: unknown
): Promise<{ content: { type: string; text?: string }[]; isError?: boolean }> {
  const args = asRecord(argsUnknown);

  try {
    switch (name) {
      case "lookup_indicator": {
        const value = typeof args.value === "string" ? args.value.trim() : "";
        if (!value) return textResult({ error: "value is required" }, true);
        const type =
          typeof args.type === "string" && INDICATOR_TYPES.includes(args.type as IndicatorType)
            ? (args.type as IndicatorType)
            : undefined;
        const session = await performLookup(actor, {
          value,
          indicatorType: type,
          refresh: Boolean(args.refresh),
        });
        return textResult(toLookupMcpSession(session));
      }
      case "get_lookup_session": {
        const sessionId =
          typeof args.sessionId === "string" ? args.sessionId.trim() : "";
        if (!sessionId) return textResult({ error: "sessionId is required" }, true);
        const session = await performGetLookupSession(actor, sessionId);
        if (!session) return textResult({ error: "Lookup session not found" }, true);
        return textResult(toLookupMcpSession(session));
      }
      case "list_lookup_history": {
        const rows = await performLookupHistory(actor);
        return textResult({ data: toLookupMcpHistory(rows) });
      }
      case "get_lookup_report": {
        const sessionId =
          typeof args.sessionId === "string" ? args.sessionId.trim() : "";
        if (!sessionId) return textResult({ error: "sessionId is required" }, true);
        const tlp =
          typeof args.tlp === "string" && SENSITIVITIES.includes(args.tlp as Sensitivity)
            ? (args.tlp as Sensitivity)
            : undefined;
        const report = await performGenerateLookupReport(
          actor,
          sessionId,
          tlp,
          ensureBriefStub
        );
        return textResult(toLookupMcpReport(report));
      }
      case "suggest_indicators": {
        const prefix = typeof args.prefix === "string" ? args.prefix : "";
        const suggestions = await performSuggestLookup(actor, prefix);
        return textResult({ data: suggestions });
      }
      default:
        return textResult({ error: `Unknown tool: ${name}` }, true);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Lookup tool failed";
    return textResult({ error: message }, true);
  }
}
