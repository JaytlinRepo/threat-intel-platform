/**
 * Shared bulk Lookup input — values array, alert paste, or a CSV/list.
 * Used by the web upload parser, MCP, and POST /api/lookup/bulk.
 */

import { parseBulkLookupUploadText } from "@/lib/ide/bulk-lookup-upload";
import { BULK_LOOKUP_MAX_SIZE } from "@/lib/ide/bulk-lookup";

export type BulkLookupInputResult =
  | { ok: true; values: string[] }
  | { ok: false; error: string };

const MISSING_INPUT_ERROR =
  "Provide values[] or text (alert paste or a CSV/list) with at least one indicator";

function stringValues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function resolveBulkLookupValues(input: {
  values?: unknown;
  text?: unknown;
}): BulkLookupInputResult {
  const fromArray = stringValues(input.values);
  if (fromArray.length > 0) {
    if (fromArray.length > BULK_LOOKUP_MAX_SIZE) {
      return {
        ok: false,
        error: `Maximum ${BULK_LOOKUP_MAX_SIZE} indicators per bulk run`,
      };
    }
    return { ok: true, values: fromArray };
  }

  if (typeof input.text === "string" && input.text.trim()) {
    const parsed = parseBulkLookupUploadText(input.text);
    if (!parsed.ok) return { ok: false, error: parsed.message };
    return { ok: true, values: parsed.values };
  }

  return { ok: false, error: MISSING_INPUT_ERROR };
}
