"use client";

import {
  reportSensitivityFromReport,
  type IndicatorReport,
} from "@/lib/indicator-report";
import { formatObservedAt } from "@/lib/utils";

export function IndicatorReportPreview({ report }: { report: IndicatorReport }) {
  const profileRows = report.profileRows ?? [];
  const assessmentBullets = report.assessmentBullets ?? [];
  const tableRows = report.tableRows ?? [];
  const headline = report.headline?.trim() || "Assessment pending";
  const tlp = reportSensitivityFromReport(report);

  let generatedLabel = report.generatedAt;
  try {
    generatedLabel = formatObservedAt(report.generatedAt);
  } catch {
    // keep raw iso
  }

  return (
    <article className="space-y-6 p-5 md:p-6">
      {tlp && (
        <div className="inline-flex rounded border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 font-mono text-[12px] font-semibold tracking-wide text-amber-100">
          {tlp}
        </div>
      )}
      <header className="space-y-1 border-b border-white/[0.06] pb-4">
        <h2 className="font-mono text-[17px] font-semibold leading-snug text-[#D6D8D8] break-all">
          {report.title.replace(/^Indicator report · /, "")}
        </h2>
        <p className="text-[13px] text-[#D6D8D8]/55">Generated {generatedLabel}</p>
      </header>

      <section className="rounded-lg border border-violet-400/25 bg-violet-500/[0.08] px-4 py-3">
        <div className="text-[10px] font-medium uppercase tracking-[0.14em] text-violet-200/70">
          Key finding
        </div>
        <p className="mt-1 text-[15px] font-medium leading-snug text-[#D6D8D8]">
          {headline}
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#D6D8D8]/55">
          Indicator profile
        </h3>
        <dl className="overflow-hidden rounded-md border border-white/10 divide-y divide-white/[0.06]">
          {profileRows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-4 gap-y-0 px-3 py-2 text-[13px]"
            >
              <dt className="text-[#D6D8D8]/55">{row.label}</dt>
              <dd className="text-[#D6D8D8]/90 break-words">{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#D6D8D8]/55">
          Maliciousness assessment
        </h3>
        <p className="text-[15px] leading-relaxed text-[#D6D8D8]/90">
          {report.maliciousnessParagraph}
        </p>
        {assessmentBullets.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-[#D6D8D8]/80">
            {assessmentBullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#D6D8D8]/55">
          Environment relationship
        </h3>
        <p className="text-[15px] leading-relaxed text-[#D6D8D8]/90">
          {report.environmentParagraph}
        </p>
      </section>

      <section className="space-y-2">
        <h3 className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#D6D8D8]/55">
          Environment observations
        </h3>
        <div className="overflow-hidden rounded-md border border-white/10">
          <div className="grid grid-cols-[minmax(0,1.1fr)_auto_minmax(0,1fr)_auto_auto] gap-x-3 gap-y-0 border-b border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] uppercase tracking-widest text-[#D6D8D8]/55">
            <div>Indicator</div>
            <div>Type</div>
            <div>Source</div>
            <div className="text-right min-w-[5.5rem]">First</div>
            <div className="text-right min-w-[5.5rem]">Last</div>
          </div>
          <ul className="divide-y divide-white/[0.06]">
            {tableRows.map((row, index) => (
              <li
                key={`${row.source}-${index}`}
                className="grid grid-cols-[minmax(0,1.1fr)_auto_minmax(0,1fr)_auto_auto] items-start gap-x-3 gap-y-1 px-3 py-2.5 text-[13px]"
              >
                <div className="font-mono text-[#D6D8D8] break-all">{row.indicator}</div>
                <div className="text-[#D6D8D8]/75 shrink-0">{row.type}</div>
                <div className="text-[#D6D8D8]/85 min-w-0">{row.source}</div>
                <div className="text-right text-[#D6D8D8]/70 shrink-0 min-w-[5.5rem] tabular-nums">
                  {row.firstObserved}
                </div>
                <div className="text-right text-[#D6D8D8]/70 shrink-0 min-w-[5.5rem] tabular-nums">
                  {row.lastObserved}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </article>
  );
}
