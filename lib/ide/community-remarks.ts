import type { IndicatorType } from "@/lib/types";

/** Closed vocabulary for community remark categories (AbuseIPDB categories + VT tags). */
export const LOOKUP_REMARK_KINDS = [
  "malicious_activity",
  "benign",
  "context",
  "false_positive",
  "other",
] as const;

export type LookupRemarkKind = (typeof LOOKUP_REMARK_KINDS)[number];

export const LOOKUP_REMARK_KIND_LABEL: Record<LookupRemarkKind, string> = {
  malicious_activity: "Malicious activity",
  benign: "Benign / harmless",
  context: "Context & attribution",
  false_positive: "False positive",
  other: "Other observation",
};

export const LOOKUP_REMARK_BODY_MIN_LENGTH = 40;
export const LOOKUP_REMARK_BODY_MAX_LENGTH = 2000;
export const LOOKUP_REMARK_COOLDOWN_MS = 15 * 60 * 1000;
export const LOOKUP_REMARK_DEDUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface LookupCommunityRemarkRecord {
  id: string;
  indicatorType: IndicatorType;
  normalizedValue: string;
  // Remarks are a global cross-tenant table; the author is identified only by
  // the truncated display name. The internal userId is never exposed to the
  // client — it would let a caller correlate one author across indicators.
  authorName: string;
  remarkKind: LookupRemarkKind;
  body: string;
  observedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Result of posting a remark. Expected outcomes (validation, cooldown, an
 * unavailable session) are returned rather than thrown so their messages reach
 * the client — thrown errors are replaced by a generic digest in production.
 */
export type LookupRemarkPostResult =
  | { ok: true; remark: LookupCommunityRemarkRecord; deduped: boolean }
  | { ok: false; error: string };

/** Reads degrade to `unavailable` instead of surfacing raw datastore errors. */
export interface LookupRemarkListResult {
  remarks: LookupCommunityRemarkRecord[];
  unavailable: boolean;
}

export function isLookupRemarkKind(value: string): value is LookupRemarkKind {
  return (LOOKUP_REMARK_KINDS as readonly string[]).includes(value);
}

export function formatLookupAuthorName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "Community member";
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0]!;
  const first = parts[0]!;
  const lastInitial = parts[parts.length - 1]![0]?.toUpperCase();
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

export function normalizeRemarkBody(body: string): string {
  return body.trim().replace(/\s+/g, " ");
}

export function validateLookupRemarkInput(input: {
  remarkKind: string;
  body: string;
  observedAt?: string | null;
}): { ok: true; remarkKind: LookupRemarkKind; body: string; observedAt: Date | null } | { ok: false; error: string } {
  if (!isLookupRemarkKind(input.remarkKind)) {
    return { ok: false, error: "Choose a remark category." };
  }

  const body = normalizeRemarkBody(input.body);
  if (body.length < LOOKUP_REMARK_BODY_MIN_LENGTH) {
    return {
      ok: false,
      error: `Add at least ${LOOKUP_REMARK_BODY_MIN_LENGTH} characters of context — what you saw, when, and why it matters.`,
    };
  }
  if (body.length > LOOKUP_REMARK_BODY_MAX_LENGTH) {
    return {
      ok: false,
      error: `Remark is too long (max ${LOOKUP_REMARK_BODY_MAX_LENGTH} characters).`,
    };
  }

  let observedAt: Date | null = null;
  if (input.observedAt) {
    const parsed = new Date(input.observedAt);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, error: "Observed date is not valid." };
    }
    if (parsed.getTime() > Date.now()) {
      return { ok: false, error: "Observed date cannot be in the future." };
    }
    observedAt = parsed;
  }

  return { ok: true, remarkKind: input.remarkKind, body, observedAt };
}

export function remarkBodiesMatch(left: string, right: string): boolean {
  return normalizeRemarkBody(left).toLowerCase() === normalizeRemarkBody(right).toLowerCase();
}
