/**
 * Lookup share links — public, read-only report permalinks.
 *
 * The stored snapshot is a frozen, sanitized IndicatorReport (already free of
 * tenant identifiers). The unguessable token is the capability: anyone with the
 * link sees exactly this report and nothing else. TLP:RED is never shareable.
 */

import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType } from "@/lib/types";

/** Links expire after 90 days by default (owners can revoke sooner). */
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
  expiresAt: string;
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
