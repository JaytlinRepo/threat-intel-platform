/**
 * Enterprise indicator-report share links — public, read-only permalinks.
 * Same capability model as Lookup shares: unguessable token, TLP:RED blocked,
 * frozen IndicatorReport snapshot (no tenant identifiers required to render).
 */

import type { IndicatorReport } from "@/lib/indicator-report";
import type { IndicatorType } from "@/lib/types";
import {
  SHARE_EXPIRY_DAYS,
  buildShareUrl as buildLookupShareUrl,
  isShareExpired,
  isShareableTlp,
  shareExpiryFrom,
} from "@/lib/ide/lookup-share";

export { SHARE_EXPIRY_DAYS, isShareExpired, isShareableTlp, shareExpiryFrom };

export interface IndicatorReportShareSnapshot {
  indicatorId: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  report: IndicatorReport;
}

export interface IndicatorReportShareView {
  token: string;
  indicatorType: IndicatorType;
  indicatorValue: string;
  tlp: string;
  report: IndicatorReport;
  createdAt: string;
  expiresAt: string;
  viewCount: number;
}

export function buildIndicatorReportShareUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/shared/reports/${token}`;
}

/** Re-export Lookup URL builder for callers that still need the Lookup path. */
export function buildLookupReportShareUrl(origin: string, token: string): string {
  return buildLookupShareUrl(origin, token);
}
