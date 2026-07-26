/**
 * Canonical observable identity for OEM ids + unique meters.
 * Type and value are always lowercased/trimmed so meter and stable id agree.
 */

import type { IndicatorType } from "@/lib/types";

const INDICATOR_TYPES: ReadonlySet<string> = new Set([
  "ip",
  "domain",
  "url",
  "email",
  "hash_sha256",
  "hash_md5",
]);

export function canonicalizeOemObservable(
  type: string,
  value: string
): { type: IndicatorType; value: string; observableKey: string } | null {
  const normalizedType = type.trim().toLowerCase();
  const normalizedValue = value.trim().toLowerCase();
  if (!INDICATOR_TYPES.has(normalizedType) || !normalizedValue) return null;
  return {
    type: normalizedType as IndicatorType,
    value: normalizedValue,
    observableKey: `${normalizedType}:${normalizedValue}`,
  };
}

export function normalizeObservableKey(type: string, value: string): string {
  return canonicalizeOemObservable(type, value)?.observableKey
    ?? `${type.trim().toLowerCase()}:${value.trim().toLowerCase()}`;
}

export function oemStableVerdictId(tenantId: string, observableKey: string): string {
  const digest = Buffer.from(`${tenantId}|${observableKey}`).toString("hex").slice(0, 24);
  return `verdict_${digest}`;
}
