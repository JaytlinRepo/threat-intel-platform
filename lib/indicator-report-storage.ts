import type { IndicatorReportRecord } from "./indicator-report";

const STORAGE_KEY_PREFIX = "threatgrid:indicator-reports:";

export function loadIndicatorReports(tenantId: string): IndicatorReportRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY_PREFIX}${tenantId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as IndicatorReportRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveIndicatorReports(
  tenantId: string,
  reports: IndicatorReportRecord[]
): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(`${STORAGE_KEY_PREFIX}${tenantId}`, JSON.stringify(reports));
  } catch {
    // sessionStorage quota or private mode — ignore
  }
}
