// Bulk submission parser — paste-many / CSV rows into SubmissionDrafts that
// reuse the existing three-layer validation stack. Shared analytical context
// (source, activity, narrative) applies to every row; each value is typed
// automatically when omitted.

import type { IndicatorType, SubmissionDraft, ValidationFinding } from "./types";
import { normalizeIndicatorValue, refangIndicatorValue } from "./indicator-normalize";
import { canProceed, matchesType, validateSchema, validateContent } from "./validation";

export interface BulkSharedContext {
  sourceOfObservation: SubmissionDraft["sourceOfObservation"];
  activityTags: string[];
  contextOfObservation: string;
  sensitivity: SubmissionDraft["sensitivity"];
  corroboratingEvidence: string;
  sourceDocumentId?: string;
}

export interface BulkParsedRow {
  lineNumber: number;
  raw: string;
  indicatorType: IndicatorType | null;
  value: string;
  parseError?: string;
}

export interface BulkValidatedRow {
  lineNumber: number;
  value: string;
  indicatorType: IndicatorType;
  findings: ValidationFinding[];
  canSubmit: boolean;
}

/** Hard cap for paste / CSV / report parses — keeps preview + submit bounded. */
export const BULK_ROW_LIMIT = 500;

/** Infer indicator type from a bare value. Checks most-specific shapes first. */
export function inferIndicatorType(value: string): IndicatorType | null {
  const trimmed = refangIndicatorValue(value).trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return "url";
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "email";
  if (/^[a-fA-F0-9]{64}$/.test(trimmed)) return "hash_sha256";
  if (/^[a-fA-F0-9]{32}$/.test(trimmed)) return "hash_md5";
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(trimmed) || /^[0-9a-fA-F:]+$/.test(trimmed)) return "ip";
  if (/^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(trimmed)) {
    return "domain";
  }
  return null;
}

/**
 * Parse pasted text — one IOC per line. Supports optional CSV columns:
 *   value
 *   type,value
 *   value,type
 */
export function parseBulkInput(text: string): BulkParsedRow[] {
  const lines = text.split(/\r?\n/);
  const rows: BulkParsedRow[] = [];

  for (let index = 0; index < lines.length; index++) {
    if (rows.length >= BULK_ROW_LIMIT) break;
    const raw = lines[index].trim();
    if (!raw || raw.startsWith("#")) continue;

    const lineNumber = index + 1;
    const parts = raw.includes(",") ? raw.split(",").map((p) => p.trim()) : [raw];

    if (parts.length === 1) {
      const value = parts[0];
      const indicatorType = inferIndicatorType(value);
      rows.push({
        lineNumber,
        raw,
        value,
        indicatorType,
        parseError: indicatorType ? undefined : "Could not infer indicator type",
      });
      continue;
    }

    const [first, second] = parts;
    const firstAsType = normalizeTypeToken(first);
    const secondAsType = normalizeTypeToken(second);

    if (firstAsType && second) {
      const normalized = normalizeIndicatorValue(firstAsType, second);
      rows.push({
        lineNumber,
        raw,
        indicatorType: firstAsType,
        value: normalized,
        parseError: matchesType(firstAsType, normalized) ? undefined : "Value does not match declared type",
      });
      continue;
    }

    if (secondAsType && first) {
      const normalized = normalizeIndicatorValue(secondAsType, first);
      rows.push({
        lineNumber,
        raw,
        indicatorType: secondAsType,
        value: normalized,
        parseError: matchesType(secondAsType, normalized) ? undefined : "Value does not match declared type",
      });
      continue;
    }

    rows.push({
      lineNumber,
      raw,
      value: first,
      indicatorType: inferIndicatorType(first),
      parseError: "Unrecognized CSV row — use value or type,value",
    });
  }

  return rows.slice(0, BULK_ROW_LIMIT);
}

export function validateBulkRows(
  rows: BulkParsedRow[],
  shared: BulkSharedContext
): BulkValidatedRow[] {
  return rows.map((row) => {
    if (row.parseError || !row.indicatorType) {
      return {
        lineNumber: row.lineNumber,
        value: row.value,
        indicatorType: row.indicatorType ?? "ip",
        findings: [
          {
            layer: 1,
            severity: "block",
            code: "bulk_parse",
            message: row.parseError ?? "Could not parse row",
            overridable: false,
          },
        ],
        canSubmit: false,
      };
    }

    const draft: SubmissionDraft = {
      indicatorType: row.indicatorType,
      value: normalizeIndicatorValue(row.indicatorType, row.value),
      ...shared,
    };
    const findings = [...validateSchema(draft), ...validateContent(draft)];
    return {
      lineNumber: row.lineNumber,
      value: row.value,
      indicatorType: row.indicatorType,
      findings,
      canSubmit: canProceed(findings),
    };
  });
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
  };
  return map[key] ?? null;
}
