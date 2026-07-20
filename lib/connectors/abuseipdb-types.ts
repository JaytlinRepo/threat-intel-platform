/** Structured AbuseIPDB check payload for UI and claim hints. */

import type { AbuseIPDBActivityProfile } from "./abuseipdb-activity";

export interface AbuseIPDBReportRow {
  reportedAt: string;
  comment: string;
  categoryIds: number[];
  categoryNames: string[];
  reporterCountryCode?: string;
}

export interface AbuseIPDBCheckData {
  ipAddress: string;
  abuseConfidenceScore: number;
  totalReports: number;
  numDistinctUsers?: number;
  lastReportedAt?: string;
  countryCode?: string;
  countryName?: string;
  usageType?: string;
  isp?: string;
  domain?: string;
  isWhitelisted?: boolean;
  isTor?: boolean;
  isPublic?: boolean;
  hostnames?: string[];
  reports?: Array<{
    reportedAt: string;
    comment: string;
    categories: number[];
    reporterCountryCode?: string;
    reporterCountryName?: string;
  }>;
}

export interface AbuseIPDBIndicatorContext {
  abuseConfidenceScore: number;
  totalReports: number;
  numDistinctUsers?: number;
  lastReportedAt?: string;
  countryCode?: string;
  countryName?: string;
  usageType?: string;
  isp?: string;
  domain?: string;
  isWhitelisted?: boolean;
  isTor?: boolean;
  hostnames?: string[];
  categorySummary: Array<{ id: number; name: string; count: number }>;
  reports: AbuseIPDBReportRow[];
  /** Identified activity type + disposition derived from report comments. */
  activityProfile?: AbuseIPDBActivityProfile;
}
