import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Bucket } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const RELATIVE_TIME_UNITS: { unit: Intl.RelativeTimeFormatUnit; ms: number }[] = [
  { unit: "year", ms: 365 * 24 * 3600 * 1000 },
  { unit: "month", ms: 30 * 24 * 3600 * 1000 },
  { unit: "day", ms: 24 * 3600 * 1000 },
  { unit: "hour", ms: 3600 * 1000 },
  { unit: "minute", ms: 60 * 1000 },
  { unit: "second", ms: 1000 },
];

/** Lazy so the first call binds the runtime locale (SSR vs client). */
let relativeTimeFormatter: Intl.RelativeTimeFormat | undefined;

export function relativeTime(iso: string): string {
  try {
    relativeTimeFormatter ??= new Intl.RelativeTimeFormat(undefined, { numeric: "always" });
    const diffMs = new Date(iso).getTime() - Date.now();
    if (Number.isNaN(diffMs)) return iso;
    const absoluteMs = Math.abs(diffMs);
    const { unit, ms } =
      RELATIVE_TIME_UNITS.find((candidate) => absoluteMs >= candidate.ms) ??
      RELATIVE_TIME_UNITS[RELATIVE_TIME_UNITS.length - 1]!;
    return relativeTimeFormatter.format(Math.round(diffMs / ms), unit);
  } catch {
    return iso;
  }
}

const OBSERVED_AT_FORMAT: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

/** Lazy so the first call binds the runtime locale (SSR vs client). */
let observedAtFormatter: Intl.DateTimeFormat | undefined;

/** Locale-aware absolute timestamp for observation columns. */
export function formatObservedAt(iso: string): string {
  try {
    observedAtFormatter ??= new Intl.DateTimeFormat(undefined, OBSERVED_AT_FORMAT);
    return observedAtFormatter.format(new Date(iso));
  } catch {
    return iso;
  }
}

export function bucketColor(b: Bucket): string {
  return {
    critical: "bg-sev-critical/15 text-sev-critical border-sev-critical/30",
    high: "bg-sev-high/15 text-sev-high border-sev-high/30",
    medium: "bg-sev-medium/15 text-sev-medium border-sev-medium/30",
    low: "bg-sev-low/15 text-sev-low border-sev-low/30",
    benign: "bg-sev-benign/15 text-sev-benign border-sev-benign/30",
    unknown: "bg-sev-unknown/15 text-sev-unknown border-sev-unknown/30",
  }[b];
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}
