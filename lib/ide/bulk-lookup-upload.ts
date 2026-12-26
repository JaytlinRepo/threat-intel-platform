/**
 * Client-side parse of an analyst-uploaded indicator list (.txt / .csv / .tsv).
 * Does not upload the file; values stay in the browser until the bulk lookup.
 */

import { extractIocsFromText } from "@/lib/agent/attachments";
import { parseLookupInput } from "@/lib/ide/lookup-quota";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";
import { lookupSegmentKey } from "@/lib/ide/lookup-search-input";

export const BULK_LOOKUP_UPLOAD_ACCEPT = ".txt,.csv,.tsv,text/plain,text/csv";
export const BULK_LOOKUP_UPLOAD_MAX_BYTES = 256 * 1024;

export type BulkLookupUploadParse =
  | { ok: true; values: string[] }
  | { ok: false; message: string };

const HEADER_RE = /^(indicator|ioc|value|hash|ip|domain|url|observable)s?$/i;

function firstColumn(line: string): string {
  const trimmed = line.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("\"")) {
    const end = trimmed.indexOf("\"", 1);
    if (end > 0) return trimmed.slice(1, end).trim();
  }
  const comma = trimmed.search(/[,;\t]/);
  return (comma === -1 ? trimmed : trimmed.slice(0, comma)).trim();
}

function uniqueValues(raw: string[]): string[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const item of raw) {
    const key = lookupSegmentKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    values.push(item);
  }
  return values;
}

function tokensFromLines(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const tokens: string[] = [];
  for (const [index, line] of lines.entries()) {
    const cell = firstColumn(line);
    if (!cell) continue;
    if (index === 0 && HEADER_RE.test(cell)) continue;
    try {
      tokens.push(parseLookupInput(cell).value);
    } catch {
      tokens.push(cell);
    }
  }
  return uniqueValues(tokens);
}

export function parseBulkLookupUploadText(text: string): BulkLookupUploadParse {
  const trimmed = text.replace(/^\uFEFF/, "").trim();
  if (!trimmed) {
    return { ok: false, message: "This file does not contain any indicators." };
  }

  const extracted = extractIocsFromText(trimmed).map((ioc) => ioc.value);
  const values = uniqueValues(extracted.length > 0 ? extracted : tokensFromLines(trimmed));

  if (values.length === 0) {
    return { ok: false, message: "This file does not contain any indicators." };
  }
  if (values.length > BULK_LOOKUP_MAX_SIZE) {
    return {
      ok: false,
      message: `This file has ${values.length} indicators. Maximum is ${BULK_LOOKUP_MAX_SIZE} per lookup.`,
    };
  }
  return { ok: true, values };
}

export function assertBulkLookupUploadFile(file: File): string | null {
  if (file.size === 0) return "This file is empty.";
  if (file.size > BULK_LOOKUP_UPLOAD_MAX_BYTES) {
    return "This file is too large. Use a text or CSV list under 256 KB.";
  }
  return null;
}
