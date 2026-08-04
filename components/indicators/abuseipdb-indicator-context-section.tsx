"use client";

import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import { abuseipdbMetadataSummary } from "@/lib/enrichment/abuseipdb-display";
import { relativeTime } from "@/lib/utils";
import { AlertTriangle, Globe2, MessageSquareQuote, ShieldAlert } from "lucide-react";

export function AbuseIPDBIndicatorContextSection({
  context,
  variant = "default",
}: {
  context: AbuseIPDBIndicatorContext;
  variant?: "default" | "compact";
}) {
  const metadataSummary = abuseipdbMetadataSummary(context);
  const hasReports = context.reports.length > 0;
  const hasCategories = context.categorySummary.length > 0;

  if (!metadataSummary && !hasReports && !hasCategories && context.abuseConfidenceScore === 0) {
    return null;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-md border px-2 py-0.5 text-[12px] font-medium ${
            context.abuseConfidenceScore >= 75
              ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
              : context.abuseConfidenceScore >= 25
                ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
                : "border-foreground/10 bg-foreground/[0.03] text-foreground/80"
          }`}
        >
          {context.abuseConfidenceScore}% abuse confidence
        </span>
        {context.totalReports > 0 && (
          <span className="text-[12px] text-foreground/60">
            {context.totalReports} report{context.totalReports === 1 ? "" : "s"}
            {context.maxAgeInDays != null ? ` (${context.maxAgeInDays}d)` : ""}
            {context.numDistinctUsers != null
              ? ` · ${context.numDistinctUsers} distinct reporter${context.numDistinctUsers === 1 ? "" : "s"}`
              : ""}
            {context.lastReportedAt ? ` · last ${relativeTime(context.lastReportedAt)}` : ""}
          </span>
        )}
        {context.isTor && (
          <span className="rounded-md border border-violet-400/25 bg-violet-500/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-violet-200/90">
            Tor exit
          </span>
        )}
        {context.isWhitelisted && (
          <span className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] uppercase tracking-widest text-emerald-200/90">
            Whitelisted
          </span>
        )}
      </div>

      {metadataSummary && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <Globe2 className="h-3.5 w-3.5" />
            Network & registration
          </div>
          <p className="text-[13px] leading-relaxed text-foreground/85">{metadataSummary}</p>
        </div>
      )}

      {hasCategories && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <ShieldAlert className="h-3.5 w-3.5" />
            Report categories · {context.categorySummary.length}
          </div>
          <ul className="flex flex-wrap gap-1.5">
            {context.categorySummary.map((row) => (
              <li
                key={row.id}
                className="rounded-md border border-foreground/10 bg-foreground/[0.02] px-2 py-1 text-[12px] text-foreground/80"
              >
                {row.name}
                <span className="ml-1 text-foreground/65">({row.count})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {hasReports && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-foreground/55">
            <MessageSquareQuote className="h-3.5 w-3.5" />
            Recent reports · {context.reports.length}
            {context.totalReports > context.reports.length
              ? ` of ${context.totalReports}`
              : ""}
          </div>
          {variant !== "compact" && (
            <p className="text-[12px] text-foreground/60">
              Verbose check data from AbuseIPDB — categories and reporter comments.
            </p>
          )}
          <ul className={variant === "compact" ? "space-y-1.5" : "space-y-2"}>
            {context.reports.map((report, index) => (
              <li
                key={`${report.reportedAt}:${index}`}
                className="rounded-lg border border-foreground/10 px-3 py-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {report.categoryNames.map((name) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1 rounded border border-amber-400/20 bg-amber-500/5 px-1.5 py-0.5 text-[11px] text-amber-950 dark:text-amber-950 dark:text-amber-100/90"
                      >
                        <AlertTriangle className="h-3 w-3 opacity-70" />
                        {name}
                      </span>
                    ))}
                  </div>
                  <span className="shrink-0 text-[11px] text-foreground/65">
                    {relativeTime(report.reportedAt)}
                    {report.reporterCountryCode ? ` · ${report.reporterCountryCode}` : ""}
                  </span>
                </div>
                {report.comment && (
                  <p className="mt-2 text-[13px] leading-relaxed text-foreground/80">
                    {report.comment}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
