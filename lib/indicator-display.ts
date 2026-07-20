import { isHashIndicatorType } from "./scoring-hash";
import type { IndicatorType } from "./types";

/** Compact single-line label for narrow lists (bulk sidebar, history). */
export function formatCompactIndicatorValue(
  type: IndicatorType | undefined,
  value: string
): string {
  if (!value) return value;

  if (type != null && isHashIndicatorType(type)) {
    if (value.length <= 24) return value;
    return `${value.slice(0, 10)}…${value.slice(-10)}`;
  }

  if (type === "url" && value.length > 56) {
    return `${value.slice(0, 40)}…`;
  }

  if (value.length > 64) {
    return `${value.slice(0, 28)}…${value.slice(-12)}`;
  }

  return value;
}

export function indicatorValueNeedsCompactDisplay(
  type: IndicatorType | undefined,
  value: string
): boolean {
  if (type != null && isHashIndicatorType(type)) return value.length > 24;
  if (type === "url") return value.length > 56;
  return value.length > 64;
}
