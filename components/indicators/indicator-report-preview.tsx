"use client";

import { IndicatorReportDocument } from "@/components/indicators/indicator-report-document";
import type { IndicatorReport } from "@/lib/indicator-report";

export function IndicatorReportPreview({ report }: { report: IndicatorReport }) {
  return <IndicatorReportDocument report={report} variant="preview" />;
}
