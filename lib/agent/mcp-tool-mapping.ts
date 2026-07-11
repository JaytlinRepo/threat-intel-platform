/**
 * Map the planner's single `query` string onto an MCP tool's argument schema,
 * and fold an MCP tool result into research claims. Pure — unit-testable, no I/O.
 * MCP output is UNTRUSTED: claims are tagged with their external source and
 * length-capped so they can't dominate the grounded synthesis prompt.
 */

import type { McpContentBlock, McpToolResult } from "@/lib/server/mcp/types";

const MAX_CLAIM_CHARS = 2_000;

/** Property names that a free-text query most naturally fills. */
const PREFERRED_ARG_NAMES = [
  "query",
  "q",
  "search",
  "input",
  "text",
  "indicator",
  "ioc",
  "value",
  "target",
  "ip",
  "domain",
  "host",
  "hostname",
  "url",
  "hash",
  "question",
  "repoName",
  "name",
];

export function mapQueryToArgs(
  inputSchema: Record<string, unknown> | undefined,
  query: string
): Record<string, unknown> {
  const properties =
    inputSchema && typeof inputSchema.properties === "object"
      ? (inputSchema.properties as Record<string, { type?: unknown }>)
      : null;
  if (!properties) return { query };

  const names = Object.keys(properties);
  if (names.length === 0) return { query };

  const isString = (n: string) =>
    !properties[n]?.type || properties[n]?.type === "string";
  const required = Array.isArray(inputSchema?.required)
    ? (inputSchema!.required as string[])
    : [];

  const pick =
    PREFERRED_ARG_NAMES.find((n) => names.includes(n) && isString(n)) ??
    required.find((n) => isString(n)) ??
    names.find((n) => isString(n));

  return pick ? { [pick]: query } : { query };
}

function blockText(block: McpContentBlock): string {
  if (block.type === "text" && typeof block.text === "string") return block.text;
  if (block.type === "resource" && typeof block.text === "string") return block.text;
  return "";
}

export function mcpResultToClaims(
  result: McpToolResult,
  serverName: string,
  toolName: string
): { claims: Array<{ source: string; fact: string }>; isError: boolean } {
  const combined = result.content
    .map(blockText)
    .filter(Boolean)
    .join("\n")
    .trim()
    .slice(0, MAX_CLAIM_CHARS);

  const source = `${serverName} · ${toolName} (external MCP tool)`;
  if (!combined) {
    return { claims: [], isError: Boolean(result.isError) };
  }
  return {
    claims: [{ source, fact: combined }],
    isError: Boolean(result.isError),
  };
}
