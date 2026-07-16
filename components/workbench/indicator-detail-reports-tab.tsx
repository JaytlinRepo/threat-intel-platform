"use client";

import { FileText } from "lucide-react";
import type { IndicatorReportRecord } from "@/lib/indicator-report";
import type { User } from "@/lib/types";
import { formatObservedAt, relativeTime } from "@/lib/utils";

export function IndicatorDetailReportsTab({
  reports,
  users,
  onOpenReport,
  onGenerateReport,
}: {
  reports: IndicatorReportRecord[];
  users: User[];
  onOpenReport: (record: IndicatorReportRecord) => void;
  onGenerateReport: (sensitivity?: import("@/lib/types").Sensitivity) => void;
}) {
  const userById = new Map(users.map((u) => [u.id, u]));

  if (reports.length === 0) {
    return (
      <div className="space-y-4 py-2">
        <p className="text-[15px] text-foreground/70">
          No reports generated for this indicator yet. Use{" "}
          <button
            type="button"
            onClick={() => onGenerateReport()}
            className="font-medium text-violet-200/90 underline-offset-2 hover:underline"
          >
            Report
          </button>{" "}
          in the header to create one.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 py-1">
      <p className="text-[13px] text-foreground/60">
        {reports.length} report{reports.length === 1 ? "" : "s"} generated this session.
      </p>
      <ul className="divide-y divide-foreground/[0.06] overflow-hidden rounded-md border border-foreground/10">
        {reports.map((record) => {
          const author = userById.get(record.generatedBy);
          const authorLabel = record.generatedByName ?? author?.fullName ?? record.generatedBy;
          let generatedLabel = record.generatedAt;
          try {
            generatedLabel = formatObservedAt(record.generatedAt);
          } catch {
            // keep iso
          }
          return (
            <li key={record.id}>
              <button
                type="button"
                onClick={() => onOpenReport(record)}
                className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.03]"
              >
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-violet-300/80" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[14px] font-medium text-foreground">
                    {generatedLabel}
                  </div>
                  <div className="text-[13px] text-foreground/60">
                    {authorLabel}
                    <span className="mx-1.5">·</span>
                    {relativeTime(record.generatedAt)}
                  </div>
                  <p className="line-clamp-2 text-[13px] leading-snug text-foreground/75">
                    {record.payload.headline}
                  </p>
                  {record.payload.reportSensitivity && (
                    <div className="font-mono text-[11px] text-amber-900 dark:text-amber-200/80">
                      {record.payload.reportSensitivity}
                    </div>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
