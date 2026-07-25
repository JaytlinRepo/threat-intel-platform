import type { McpToolDef } from "@/lib/server/mcp/types";
import type { LookupActor } from "@/lib/ide/lookup-ops";
import {
  performGenerateLookupReport,
  performGetLookupSession,
  performLookup,
  performLookupHistory,
  performSuggestLookup,
} from "@/lib/ide/lookup-ops";
import { ensureLookupBrief } from "@/lib/ide/lookup-brief";
import {
  performBulkLookup,
  rankBulkLookupForTriage,
} from "@/lib/ide/bulk-lookup-ops";
import {
  formatBulkLookupExport,
  sessionToLookupExportFormat,
} from "@/lib/ide/bulk-lookup-export";
import { extractIocsFromText } from "@/lib/agent/attachments";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";
import type { LookupExportFormat } from "@/lib/ide/lookup-export";
import type { IndicatorType, Sensitivity } from "@/lib/types";
import { toLookupMcpHistory, toLookupMcpReport, toLookupMcpSession } from "./dto";
import type { IdeBulkLookupRow } from "@/lib/ide/bulk-lookup";

export const LOOKUP_MCP_SERVER_INFO = {
  name: "intellescope-lookup",
  version: "1.1.0",
} as const;

export const LOOKUP_MCP_PROTOCOL_VERSION = "2025-06-18";

const INDICATOR_TYPES: IndicatorType[] = [
  "ip",
  "domain",
  "url",
  "hash_sha256",
  "hash_md5",
];

const SENSITIVITIES: Sensitivity[] = [
  "TLP:CLEAR",
  "TLP:GREEN",
  "TLP:AMBER",
  "TLP:AMBER+STRICT",
  "TLP:RED",
];

const EXPORT_FORMATS: LookupExportFormat[] = ["markdown", "csv", "stix"];

export const LOOKUP_MCP_TOOLS: McpToolDef[] = [
  {
    name: "parse_indicators",
    description:
      "Defang and extract IOCs from pasted alert/ticket text (hxxp, [.], etc.). Does not bill usage. Feed values into bulk_lookup_indicators.",
    inputSchema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "Raw paste from an alert, email, or ticket",
        },
        limit: {
          type: "number",
          description: `Max indicators to return (default 50, hard cap ${BULK_LOOKUP_MAX_SIZE})`,
        },
      },
      required: ["text"],
    },
  },
  {
    name: "lookup_indicator",
    description:
      "Research one IP, domain, URL, or hash with vendor enrichment and a transparent score. Counts against Lookup daily usage.",
    inputSchema: {
      type: "object",
      properties: {
        value: {
          type: "string",
          description: "Indicator value to research (defanged forms accepted)",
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
    name: "bulk_lookup_indicators",
    description:
      "Triage many IOCs from an alert in one call — enrich, score, and return ranked verdicts (highest score first). Accepts a values array or free-text paste. Counts one lookup per new unique indicator (max 50).",
    inputSchema: {
      type: "object",
      properties: {
        values: {
          type: "array",
          items: { type: "string" },
          description: "Indicator values (already parsed). Prefer this after parse_indicators.",
        },
        text: {
          type: "string",
          description:
            "Optional alert paste — defanged and extracted when values is omitted",
        },
        exportFormat: {
          type: "string",
          enum: EXPORT_FORMATS,
          description:
            "Optional: also return a ready-to-paste markdown, CSV, or STIX 2.1 body for tickets/SIEM",
        },
      },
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
    description:
      "List recent Lookup sessions for the authenticated account. Optionally filter by a substring of the indicator value (matches the history sidebar's search). Does not bill usage.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Optional case-insensitive substring — returns only sessions whose indicator value contains it (e.g. \"45.148\").",
        },
        limit: {
          type: "number",
          description: "Optional max rows to return (default 50, hard cap 50)",
        },
      },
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
    name: "export_lookup",
    description:
      "Copy-as export for one session — markdown, CSV, or STIX 2.1 for tickets and SIEMs. Does not bill usage.",
    inputSchema: {
      type: "object",
      properties: {
        sessionId: { type: "string", description: "Lookup session id" },
        format: {
          type: "string",
          enum: EXPORT_FORMATS,
          description: "Export format (default markdown)",
        },
      },
      required: ["sessionId"],
    },
  },
  {
    name: "export_bulk_lookup",
    description:
      "Copy-as export for a prior bulk triage — pass sessionIds from bulk_lookup_indicators. Formats: markdown, CSV, or STIX 2.1 bundle. Does not bill usage.",
    inputSchema: {
      type: "object",
      properties: {
        sessionIds: {
          type: "array",
          items: { type: "string" },
          description: "Session ids from a bulk triage (order preserved in export)",
        },
        format: {
          type: "string",
          enum: EXPORT_FORMATS,
          description: "Export format (default markdown)",
        },
      },
      required: ["sessionIds"],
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

function parseExportFormat(value: unknown): LookupExportFormat {
  if (typeof value === "string" && EXPORT_FORMATS.includes(value as LookupExportFormat)) {
    return value as LookupExportFormat;
  }
  return "markdown";
}

function compactBulkRows(rows: IdeBulkLookupRow[]) {
  return rows.map((row, index) => ({
    rank: index + 1,
    line: row.line,
    value: row.normalizedValue ?? row.value,
    type: row.indicatorType ?? null,
    sessionId: row.sessionId ?? null,
    score: row.verdictChip ? Math.round(row.verdictChip.score) : null,
    severity: row.verdictChip?.severity ?? null,
    activityClass: row.inferredActivityClass ?? null,
    headline: row.headline ?? null,
    error: row.error ?? null,
  }));
}

function resolveBulkInputValues(args: Record<string, unknown>): string[] {
  if (Array.isArray(args.values)) {
    return args.values
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.trim())
      .filter(Boolean);
  }
  if (typeof args.text === "string" && args.text.trim()) {
    return extractIocsFromText(args.text, BULK_LOOKUP_MAX_SIZE).map((ioc) => ioc.value);
  }
  return [];
}

export async function callLookupMcpTool(
  actor: LookupActor,
  name: string,
  argsUnknown: unknown
): Promise<{ content: { type: string; text?: string }[]; isError?: boolean }> {
  const args = asRecord(argsUnknown);

  try {
    switch (name) {
      case "parse_indicators": {
        const text = typeof args.text === "string" ? args.text : "";
        if (!text.trim()) return textResult({ error: "text is required" }, true);
        const limitRaw = typeof args.limit === "number" ? args.limit : BULK_LOOKUP_MAX_SIZE;
        const limit = Math.max(1, Math.min(BULK_LOOKUP_MAX_SIZE, Math.floor(limitRaw)));
        const indicators = extractIocsFromText(text, limit);
        return textResult({
          count: indicators.length,
          values: indicators.map((ioc) => ioc.value),
          indicators,
        });
      }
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
      case "bulk_lookup_indicators": {
        const values = resolveBulkInputValues(args);
        if (values.length === 0) {
          return textResult(
            { error: "Provide values[] or text with at least one indicator" },
            true
          );
        }
        const { results, summary } = await performBulkLookup(actor, values);
        const ranked = rankBulkLookupForTriage(results);
        const exportFormat =
          typeof args.exportFormat === "string" ? parseExportFormat(args.exportFormat) : null;
        return textResult({
          summary,
          ranked: compactBulkRows(ranked),
          ...(exportFormat
            ? {
                exportFormat,
                export: formatBulkLookupExport(ranked, exportFormat),
              }
            : {}),
        });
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
        // Filter + cap in-memory over the same default page the history sidebar
        // loads, so `query` matches the panel's substring search exactly.
        const query = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
        const filtered = query
          ? rows.filter((row) =>
              (row.normalizedValue || row.value).toLowerCase().includes(query)
            )
          : rows;
        const limit =
          typeof args.limit === "number" && Number.isFinite(args.limit)
            ? Math.max(1, Math.min(50, Math.floor(args.limit)))
            : filtered.length;
        return textResult({ data: toLookupMcpHistory(filtered.slice(0, limit)) });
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
          (id) => ensureLookupBrief(actor, id)
        );
        return textResult(toLookupMcpReport(report));
      }
      case "export_lookup": {
        const sessionId =
          typeof args.sessionId === "string" ? args.sessionId.trim() : "";
        if (!sessionId) return textResult({ error: "sessionId is required" }, true);
        const format = parseExportFormat(args.format);
        const session = await performGetLookupSession(actor, sessionId);
        if (!session) return textResult({ error: "Lookup session not found" }, true);
        return textResult({
          format,
          sessionId,
          value: session.normalizedValue,
          body: sessionToLookupExportFormat(session, format),
        });
      }
      case "export_bulk_lookup": {
        if (!Array.isArray(args.sessionIds) || args.sessionIds.length === 0) {
          return textResult({ error: "sessionIds is required" }, true);
        }
        const format = parseExportFormat(args.format);
        const rows: IdeBulkLookupRow[] = [];
        let line = 1;
        for (const rawId of args.sessionIds) {
          if (typeof rawId !== "string" || !rawId.trim()) continue;
          const session = await performGetLookupSession(actor, rawId.trim());
          if (!session) {
            rows.push({
              line,
              value: rawId,
              error: "Lookup session not found",
            });
          } else {
            rows.push({
              line,
              value: session.normalizedValue,
              sessionId: session.id,
              session,
              indicatorType: session.indicatorType,
              normalizedValue: session.normalizedValue,
              verdictChip: session.verdictChip ?? undefined,
              inferredActivityClass: session.inferredActivityClass,
              headline: session.intelProfile?.assessment.headline,
            });
          }
          line += 1;
        }
        return textResult({
          format,
          count: rows.length,
          body: formatBulkLookupExport(rows, format),
        });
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
