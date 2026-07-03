"use client";

import {
  reportSensitivityFromReport,
  type IndicatorReport,
} from "@/lib/indicator-report";
import { normalizeReportTitle, reportTlpBadgeClass } from "@/lib/report-tlp-styles";
import { formatObservedAt } from "@/lib/utils";
import type { Sensitivity } from "@/lib/types";
import { cn } from "@/lib/utils";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="mt-7 border-b border-[#d4d8e0] pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5c6478] first:mt-0">
      {children}
    </h3>
  );
}

/** Print-ready light document — matches Word / HTML export styling. */
export function IndicatorReportDocument({ report }: { report: IndicatorReport }) {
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

  const title = normalizeReportTitle(report.title);

  return (
    <article className="bg-white px-6 py-8 text-[#1a1d24] md:px-10 md:py-10">
      <header className="border-b border-[#d4d8e0] pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#5c6478]">
              Intellescope
            </p>
            <p className="text-[12px] text-[#5c6478]">Indicator assessment report</p>
          </div>
          {tlp && (
            <span
              className={cn(
                "inline-flex rounded border px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.06em]",
                reportTlpBadgeClass(tlp as Sensitivity)
              )}
            >
              {tlp}
            </span>
          )}
        </div>
        <h1 className="mt-4 break-all font-mono text-[22px] font-semibold leading-snug text-[#1a1d24]">
          {title}
        </h1>
        <p className="mt-1.5 text-[13px] text-[#5c6478]">Generated {generatedLabel}</p>
      </header>

      <section
        className="mt-6 rounded-r-md border-l-4 border-[#4f46e5] bg-[#f5f3ff] px-4 py-3"
        aria-label="Key finding"
      >
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#5c6478]">
          Key finding
        </p>
        <p className="mt-1.5 text-[16px] font-semibold leading-snug text-[#1a1d24]">{headline}</p>
      </section>

      {(report.briefSummary || (report.briefBullets?.length ?? 0) > 0) && (
        <section>
          <SectionTitle>Intel brief</SectionTitle>
          {report.briefSummary && (
            <p className="mt-3 text-[15px] leading-relaxed text-[#1a1d24]">{report.briefSummary}</p>
          )}
          {(report.briefBullets?.length ?? 0) > 0 && (
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#334155]">
              {report.briefBullets!.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {profileRows.length > 0 && (
        <section className="mt-2">
          <SectionTitle>Indicator profile</SectionTitle>
          <table className="mt-2 w-full border-collapse text-[13px]">
            <tbody>
              {profileRows.map((row) => (
                <tr key={row.label} className="border border-[#d4d8e0]">
                  <th className="w-[34%] border border-[#d4d8e0] bg-[#f8f9fb] px-3 py-2.5 text-left align-top font-semibold text-[#5c6478]">
                    {row.label}
                  </th>
                  <td
                    className={cn(
                      "border border-[#d4d8e0] px-3 py-2.5 align-top text-[#1a1d24]",
                      row.label === "Indicator" && "font-mono text-[12px]"
                    )}
                  >
                    {row.value}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {(report.maliciousnessParagraph?.trim() || assessmentBullets.length > 0) && (
        <section>
          <SectionTitle>Maliciousness assessment</SectionTitle>
          {report.maliciousnessParagraph?.trim() && (
            <p className="mt-3 text-[15px] leading-relaxed text-[#1a1d24]">
              {report.maliciousnessParagraph}
            </p>
          )}
          {assessmentBullets.length > 0 && (
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed text-[#334155]">
              {assessmentBullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {report.environmentParagraph?.trim() && (
        <section>
          <SectionTitle>Environment relationship</SectionTitle>
          <p className="mt-3 text-[15px] leading-relaxed text-[#1a1d24]">
            {report.environmentParagraph}
          </p>
        </section>
      )}

      {tableRows.length > 0 && (
        <section>
          <SectionTitle>Vendor observations</SectionTitle>
          <div className="mt-2 overflow-hidden rounded-md border border-[#d4d8e0]">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="bg-[#f4f5f8] text-left text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5c6478]">
                  <th className="border-b border-[#d4d8e0] px-3 py-2.5">Indicator</th>
                  <th className="border-b border-[#d4d8e0] px-3 py-2.5">Type</th>
                  <th className="border-b border-[#d4d8e0] px-3 py-2.5">Source / finding</th>
                  <th className="border-b border-[#d4d8e0] px-3 py-2.5 text-right">Last seen</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, index) => (
                  <tr
                    key={`${row.source}-${index}`}
                    className={cn(index % 2 === 1 && "bg-[#fafbfc]")}
                  >
                    <td className="border-t border-[#d4d8e0] px-3 py-2.5 font-mono text-[12px] align-top">
                      {row.indicator}
                    </td>
                    <td className="border-t border-[#d4d8e0] px-3 py-2.5 align-top text-[#334155]">
                      {row.type}
                    </td>
                    <td className="border-t border-[#d4d8e0] px-3 py-2.5 align-top text-[#1a1d24]">
                      {row.source}
                    </td>
                    <td className="border-t border-[#d4d8e0] px-3 py-2.5 text-right align-top tabular-nums text-[#5c6478]">
                      {row.lastObserved}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <footer className="mt-10 border-t border-[#d4d8e0] pt-3 text-[11px] text-[#5c6478]">
        Intellescope Lookup · External vendor enrichment only · Not for automated blocking
      </footer>
    </article>
  );
}
