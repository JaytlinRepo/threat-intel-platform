/**
 * Parse an uploaded indicator report into bulk-submit rows.
 * Handles line/CSV lists, structured JSON (incl. STIX 2 bundles), and
 * free-text / markdown reports via IOC extraction.
 */

import { extractIocsFromText } from "@/lib/agent/attachments";
import {
  inferIndicatorType,
  parseBulkInput,
  BULK_ROW_LIMIT,
  type BulkParsedRow,
} from "@/lib/bulk-submit";
import { INDICATOR_REPORT_ACCEPT } from "@/lib/extract-report-text";
import { normalizeIndicatorValue } from "@/lib/indicator-normalize";
import type { IndicatorType } from "@/lib/types";
import { matchesType } from "@/lib/validation";

export { INDICATOR_REPORT_ACCEPT };

export function parseIndicatorReport(text: string): BulkParsedRow[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const fromJson = tryParseJsonReport(trimmed);
  if (fromJson && fromJson.length > 0) return dedupeRows(fromJson).slice(0, BULK_ROW_LIMIT);

  const lineRows = parseBulkInput(trimmed);
  const validLineCount = lineRows.filter(
    (row) => !row.parseError && row.indicatorType
  ).length;

  // Dense IOC list / CSV — prefer explicit line parse over free-text scrape.
  if (lineRows.length > 0 && validLineCount >= Math.max(1, lineRows.length * 0.4)) {
    return lineRows.slice(0, BULK_ROW_LIMIT);
  }

  const extracted = extractIocsFromText(trimmed, BULK_ROW_LIMIT);
  if (extracted.length === 0) return lineRows.slice(0, BULK_ROW_LIMIT);

  return extracted.map((ioc, index) => ({
    lineNumber: index + 1,
    raw: ioc.value,
    indicatorType: ioc.type,
    value: ioc.value,
  }));
}

function tryParseJsonReport(text: string): BulkParsedRow[] | null {
  if (!(text.startsWith("{") || text.startsWith("["))) return null;
  try {
    return rowsFromJsonValue(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

function rowsFromJsonValue(data: unknown, startLine = 1): BulkParsedRow[] {
  if (typeof data === "string") {
    return rowFromValue(data, null, startLine);
  }

  if (Array.isArray(data)) {
    const rows: BulkParsedRow[] = [];
    let line = startLine;
    for (const item of data) {
      const chunk = rowsFromJsonValue(item, line);
      rows.push(...chunk);
      line += Math.max(chunk.length, 1);
    }
    return rows;
  }

  if (!data || typeof data !== "object") return [];

  const record = data as Record<string, unknown>;

  // STIX 2.x bundle
  if (record.type === "bundle" && Array.isArray(record.objects)) {
    return rowsFromStixObjects(record.objects, startLine);
  }

  if (Array.isArray(record.objects) && typeof record.id === "string") {
    return rowsFromStixObjects(record.objects, startLine);
  }

  if (Array.isArray(record.indicators)) {
    return rowsFromJsonValue(record.indicators, startLine);
  }

  if (Array.isArray(record.iocs)) {
    return rowsFromJsonValue(record.iocs, startLine);
  }

  if (typeof record.pattern === "string" && record.type === "indicator") {
    return rowsFromStixPattern(record.pattern, startLine);
  }

  // Single structured indicator object
  const value = pickString(record, ["value", "indicator", "ioc", "observable"]);
  const typeToken = pickString(record, ["type", "indicator_type", "indicatorType", "kind"]);
  if (value) {
    return rowFromValue(value, typeToken, startLine);
  }

  return [];
}

function rowsFromStixObjects(objects: unknown[], startLine: number): BulkParsedRow[] {
  const rows: BulkParsedRow[] = [];
  let line = startLine;
  for (const object of objects) {
    if (!object || typeof object !== "object") continue;
    const record = object as Record<string, unknown>;
    if (record.type !== "indicator" || typeof record.pattern !== "string") continue;
    const chunk = rowsFromStixPattern(record.pattern, line);
    rows.push(...chunk);
    line += Math.max(chunk.length, 1);
  }
  return rows;
}

/** Pull typed values from STIX 2 pattern clauses. */
function rowsFromStixPattern(pattern: string, startLine: number): BulkParsedRow[] {
  const rows: BulkParsedRow[] = [];
  let line = startLine;

  const clauses: Array<{ re: RegExp; type: IndicatorType | "hash" }> = [
    { re: /ipv4-addr:value\s*=\s*'([^']+)'/gi, type: "ip" },
    { re: /ipv6-addr:value\s*=\s*'([^']+)'/gi, type: "ip" },
    { re: /domain-name:value\s*=\s*'([^']+)'/gi, type: "domain" },
    { re: /hostname:value\s*=\s*'([^']+)'/gi, type: "domain" },
    { re: /url:value\s*=\s*'([^']+)'/gi, type: "url" },
    { re: /email-addr:value\s*=\s*'([^']+)'/gi, type: "email" },
    {
      re: /file:hashes\.(?:SHA-256|'SHA-256'|MD5|'MD5')\s*=\s*'([^']+)'/gi,
      type: "hash",
    },
  ];

  for (const { re, type } of clauses) {
    for (const match of pattern.matchAll(re)) {
      const raw = match[1];
      const resolved: IndicatorType | null =
        type === "hash" ? inferIndicatorType(raw) : type;
      if (!resolved) continue;
      rows.push(...rowFromValue(raw, resolved, line));
      line += 1;
    }
  }

  if (rows.length > 0) return rows;

  // Fallback: scrape any IOCs embedded in the pattern string.
  return extractIocsFromText(pattern, 20).map((ioc, index) => ({
    lineNumber: startLine + index,
    raw: ioc.value,
    indicatorType: ioc.type,
    value: ioc.value,
  }));
}

function rowFromValue(
  rawValue: string,
  typeToken: string | IndicatorType | null,
  lineNumber: number
): BulkParsedRow[] {
  const value = rawValue.trim();
  if (!value) return [];

  const declared =
    typeof typeToken === "string" ? normalizeTypeToken(typeToken) : typeToken;
  const indicatorType = declared ?? inferIndicatorType(value);

  if (!indicatorType) {
    return [
      {
        lineNumber,
        raw: value,
        value,
        indicatorType: null,
        parseError: "Could not infer indicator type",
      },
    ];
  }

  const normalized = normalizeIndicatorValue(indicatorType, value);
  return [
    {
      lineNumber,
      raw: value,
      indicatorType,
      value: normalized,
      parseError: matchesType(indicatorType, normalized)
        ? undefined
        : "Value does not match declared type",
    },
  ];
}

function pickString(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function normalizeTypeToken(token: string): IndicatorType | null {
  const key = token.toLowerCase().replace(/\s+/g, "_");
  const map: Record<string, IndicatorType> = {
    ip: "ip",
    ipv4: "ip",
    ipv6: "ip",
    domain: "domain",
    fqdn: "domain",
    hostname: "domain",
    url: "url",
    sha256: "hash_sha256",
    hash_sha256: "hash_sha256",
    md5: "hash_md5",
    hash_md5: "hash_md5",
    email: "email",
    "file-hash": "hash_sha256",
  };
  return map[key] ?? null;
}

function dedupeRows(rows: BulkParsedRow[]): BulkParsedRow[] {
  const seen = new Set<string>();
  const out: BulkParsedRow[] = [];
  for (const row of rows) {
    const key = `${row.indicatorType ?? "?"}:${row.value.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...row, lineNumber: out.length + 1 });
  }
  return out;
}
