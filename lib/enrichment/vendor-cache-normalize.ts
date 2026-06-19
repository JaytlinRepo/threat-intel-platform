import type { IndicatorType } from "../types";

/** Canonical cache key for an indicator value — shared across tenants. */
export function normalizeIndicatorValue(type: IndicatorType, value: string): string {
  const trimmed = value.trim();
  switch (type) {
    case "domain":
    case "url":
    case "hash_sha256":
    case "hash_md5":
    case "email":
      return trimmed.toLowerCase();
    default:
      return trimmed;
  }
}
