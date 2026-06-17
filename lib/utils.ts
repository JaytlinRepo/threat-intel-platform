import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { formatDistanceToNowStrict } from "date-fns";
import type { Bucket } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function relativeTime(iso: string): string {
  try {
    return formatDistanceToNowStrict(new Date(iso), { addSuffix: true });
  } catch {
    return iso;
  }
}

/** Locale-aware absolute timestamp for observation columns. */
export function formatObservedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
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
