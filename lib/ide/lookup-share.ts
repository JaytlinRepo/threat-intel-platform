/**
 * Lookup share links — public, read-only report permalinks.
 *
 * The stored snapshot is a frozen, sanitized IndicatorReport (already free of
 * tenant identifiers). The unguessable token is the capability: anyone with the
 * link sees exactly this report and nothing else. TLP:RED is never shareable.
 *
 * Lookup permalinks do not expire (expiresAt null). Enterprise indicator-report
 * shares still use shareExpiryFrom() / SHARE_EXPIRY_DAYS.
 */

import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType } from "@/lib/types";

/** Default expiry for enterprise indicator-report shares (not Lookup). */
export const SHARE_EXPIRY_DAYS = 90;

export interface LookupShareSnapshot {
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  report: IndicatorReport;
}

export interface LookupShareView {
  token: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  report: IndicatorReport;
  createdAt: string;
  /** Null when the link never expires (Lookup forever policy). */
  expiresAt: string | null;
  viewCount: number;
}

export function shareExpiryFrom(now: Date = new Date()): Date {
  return new Date(now.getTime() + SHARE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
}

export function isShareExpired(
  expiresAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!expiresAt) return false;
  const ts = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  return Number.isFinite(ts) && ts <= now.getTime();
}

export function buildShareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/lookup/shared/${token}`;
}

/** TLP:RED reports must never be exposed on a public link. */
export function isShareableTlp(sensitivity: string | null | undefined): boolean {
  return !/red/i.test(sensitivity ?? "");
}
