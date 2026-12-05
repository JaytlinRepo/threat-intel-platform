"use client";

import Image from "next/image";
import {
  reportSensitivityFromReport,
  type IndicatorReport,
} from "@/lib/indicator-report";
import { REPORT_AUDIENCE_LABEL } from "@/lib/report/audience";
import { normalizeReportTitle, reportTlpBadgeClass } from "@/lib/report-tlp-styles";
import { BRAND_WORDMARK } from "@/lib/brand";
import { formatObservedAt } from "@/lib/utils";
import type { Sensitivity } from "@/lib/types";
import { cn } from "@/lib/utils";
import { groupTechniquesByTactic, TACTIC_LABEL, mitreUrl } from "@/lib/mitre";

export type ReportDocumentVariant = "preview" | "print";

type ReportTheme = {
  article: string;
  headerBorder: string;
  brand: string;
  muted: string;
  title: string;
  body: string;
  bodySecondary: string;
  sectionBorder: string;
  sectionTitle: string;
  verdictBox: string;
  verdictDivider: string;
  keyFinding: string;
  tableBorder: string;
  tableHead: string;
  tableHeadText: string;
  tableLabel: string;
  tableCell: string;
  tableAlt: string;
  techniqueChip: string;
  techniqueId: string;
  techniqueName: string;
  footerBorder: string;
  footer: string;
};

const PRINT_THEME: ReportTheme = {
  article: "bg-white px-6 py-8 text-[#1a1d24] md:px-10 md:py-10",
  headerBorder: "border-[#d4d8e0]",
  brand: "text-[#5c6478]",
  muted: "text-[#5c6478]",
  title: "text-[#1a1d24]",
  body: "text-[#1a1d24]",
  bodySecondary: "text-[#334155]",
  sectionBorder: "border-[#d4d8e0]",
  sectionTitle: "text-[#5c6478]",
  verdictBox: "border-[#d4d8e0] bg-[#f8f9fb]",
  verdictDivider: "border-[#e2e5ec]",
  keyFinding: "border-[#4f46e5] bg-[#f5f3ff]",
  tableBorder: "border-[#d4d8e0]",
  tableHead: "bg-[#f4f5f8]",
  tableHeadText: "text-[#5c6478]",
  tableLabel: "bg-[#f8f9fb] text-[#5c6478]",
  tableCell: "text-[#1a1d24]",
  tableAlt: "bg-[#fafbfc]",
  techniqueChip: "border-[#d4d8e0] bg-white",
  techniqueId: "text-[#4f46e5]",
  techniqueName: "text-[#334155]",
  footerBorder: "border-[#d4d8e0]",
  footer: "text-[#5c6478]",
};

/** In-app preview — semantic tokens so light/dark follow the app theme. */
const PREVIEW_THEME: ReportTheme = {
  article: "bg-transparent px-6 py-8 text-foreground md:px-10 md:py-10",
  headerBorder: "border-foreground/10",
  brand: "text-foreground/55",
  muted: "text-foreground/65",
  title: "text-foreground",
  body: "text-foreground",
  bodySecondary: "text-foreground/80",
  sectionBorder: "border-foreground/10",
  sectionTitle: "text-foreground/55",
  verdictBox: "border-foreground/10 bg-foreground/[0.03]",
  verdictDivider: "border-foreground/10",
  keyFinding:
    "border-[hsl(var(--brand-cyan))] bg-[hsl(var(--brand-cyan))]/[0.08]",
  tableBorder: "border-foreground/10",
  tableHead: "bg-foreground/[0.04] dark:bg-black/20",
  tableHeadText: "text-foreground/55",
  tableLabel: "bg-foreground/[0.03] text-foreground/65",
  tableCell: "text-foreground",
  tableAlt: "bg-foreground/[0.02]",
  techniqueChip: "border-foreground/15 bg-foreground/[0.03]",
  techniqueId: "text-[hsl(var(--brand-cyan))]",
  techniqueName: "text-foreground/80",
  footerBorder: "border-foreground/10",
  footer: "text-foreground/55",
};

function VerdictBanner({
  verdict,
  theme,
  themedPreview,
}: {
  verdict: NonNullable<IndicatorReport["verdict"]>;
  theme: ReportTheme;
  /** When true, accent colors follow light/dark via CSS (in-app preview). */
  themedPreview: boolean;
}) {
  const critical = verdict.score >= 800;
  const elevated = verdict.score >= 500 && verdict.score < 800;
  const printAccent = critical ? "#dc2626" : elevated ? "#d97706" : "#3f7a3f";
  const accentClass = themedPreview
    ? critical
      ? "text-red-600 dark:text-red-400"
      : elevated
        ? "text-amber-600 dark:text-amber-400"
        : "text-emerald-700 dark:text-emerald-300"
    : null;
  return (
    <section
      className={cn(
        "mt-6 flex flex-wrap items-stretch gap-4 rounded-md border px-4 py-3",
        theme.verdictBox
      )}
      aria-label="Verdict"
    >
      <div className="min-w-[8rem]">
        <p
          className={cn(
            "text-[10px] font-semibold uppercase tracking-[0.12em]",
            theme.muted
          )}
        >
          Threat score
        </p>
        <p
          className={cn(
            "mt-0.5 text-[30px] font-bold leading-none tabular-nums",
            accentClass
          )}
          style={accentClass ? undefined : { color: printAccent }}
        >
          {verdict.score}
          <span className={cn("text-[13px] font-medium", theme.muted)}>/1000</span>
        </p>
        <p
          className={cn(
            "mt-1 text-[11px] font-semibold uppercase tracking-wide",
            accentClass
          )}
          style={accentClass ? undefined : { color: printAccent }}
        >
          {verdict.severityLabel}
        </p>
      </div>
      <div
        className={cn(
          "flex flex-col justify-center gap-1 border-l pl-4 text-[12px]",
          theme.verdictDivider,
          theme.bodySecondary
        )}
      >
        <div>
          <span className={theme.muted}>Uncertainty band: </span>
          <span className="font-medium tabular-nums">
            {verdict.uncertaintyLow}–{verdict.uncertaintyHigh}
          </span>
        </div>
        <div>
          <span className={theme.muted}>Confidence: </span>
          <span className="font-medium tabular-nums">{verdict.confidence}%</span>
        </div>
      </div>
    </section>
  );
}

function AttackMappingSection({
  techniques,
  theme,
}: {
  techniques: string[];
  theme: ReportTheme;
}) {
  const groups = groupTechniquesByTactic(techniques);
  if (groups.length === 0) return null;
  return (
    <section>
      <h3
        className={cn(
          "mt-7 border-b pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]",
          theme.sectionBorder,
          theme.sectionTitle
        )}
      >
        MITRE ATT&amp;CK mapping
      </h3>
      <table className="mt-2 w-full border-collapse text-[13px]">
        <tbody>
          {groups.map((group) => (
            <tr key={group.tactic} className={cn("border", theme.tableBorder)}>
              <th
                className={cn(
                  "w-[30%] border px-3 py-2.5 text-left align-top font-semibold",
                  theme.tableBorder,
                  theme.tableLabel
                )}
              >
                {TACTIC_LABEL[group.tactic]}
              </th>
              <td className={cn("border px-3 py-2.5 align-top", theme.tableBorder, theme.tableCell)}>
                <div className="flex flex-wrap gap-1.5">
                  {group.techniques.map((t) => (
                    <a
                      key={t.id}
                      href={mitreUrl(t.id)}
                      target="_blank"
                      rel="noreferrer"
                      className={cn(
                        "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[12px] no-underline",
                        theme.techniqueChip
                      )}
                    >
                      <span className={cn("font-mono font-semibold", theme.techniqueId)}>
                        {t.id}
                      </span>
                      <span className={theme.techniqueName}>{t.name}</span>
                    </a>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function SectionTitle({
  children,
  theme,
}: {
  children: React.ReactNode;
  theme: ReportTheme;
}) {
  return (
    <h3
      className={cn(
        "mt-7 border-b pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] first:mt-0",
        theme.sectionBorder,
        theme.sectionTitle
      )}
    >
      {children}
    </h3>
  );
}

/**
 * Report body. `preview` matches Lookup chrome; `print` stays light for Word/HTML export.
 */
export function IndicatorReportDocument({
  report,
  variant = "print",
}: {
  report: IndicatorReport;
  variant?: ReportDocumentVariant;
}) {
  const theme = variant === "preview" ? PREVIEW_THEME : PRINT_THEME;
  const themedPreview = variant === "preview";
  const profileRows = report.profileRows ?? [];
  const assessmentBullets = report.assessmentBullets ?? [];
  const tableRows = report.tableRows ?? [];
  const rationaleLines = report.rationaleLines ?? [];
  const headline = report.headline?.trim() || "Assessment pending";
  const tlp = reportSensitivityFromReport(report);
  const kindLabel =
    (report.audience && REPORT_AUDIENCE_LABEL[report.audience]) ||
    "Indicator assessment report";

  let generatedLabel = report.generatedAt;
  try {
    generatedLabel = formatObservedAt(report.generatedAt);
  } catch {
    // keep raw iso
  }

  const title =
    report.indicatorValue?.trim() ||
    normalizeReportTitle(report.title);

  return (
    <article className={theme.article}>
      <header className={cn("border-b pb-5", theme.headerBorder)}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Image
                src="/brand/globe-mark.png"
                alt=""
                width={40}
                height={40}
                className="h-10 w-10 shrink-0"
              />
              <div>
                <p
                  className={cn(
                    "text-[15px] font-semibold tracking-[0.04em]",
                    variant === "preview" ? "text-foreground" : "text-[#1a1d24]"
                  )}
                >
                  {BRAND_WORDMARK}
                </p>
                <p className={cn("text-[12px]", theme.muted)}>
                  {kindLabel}
                </p>
              </div>
            </div>
          </div>
          {tlp && (
            <span
              className={cn(
                "inline-flex rounded border px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.06em]",
                themedPreview
                  ? cn(
                      reportTlpBadgeClass(tlp as Sensitivity),
                      "dark:border-opacity-100",
                      // Dark-mode badge overrides (html.dark) — no client theme state.
                      tlp === "TLP:RED" && "dark:border-red-400/50 dark:bg-red-500/15 dark:text-red-200",
                      tlp === "TLP:AMBER+STRICT" &&
                        "dark:border-orange-400/50 dark:bg-orange-500/15 dark:text-orange-200",
                      tlp === "TLP:AMBER" &&
                        "dark:border-amber-400/50 dark:bg-amber-500/15 dark:text-amber-200",
                      tlp === "TLP:GREEN" &&
                        "dark:border-emerald-400/50 dark:bg-emerald-500/15 dark:text-emerald-200",
                      tlp === "TLP:CLEAR" &&
                        "dark:border-foreground/20 dark:bg-foreground/[0.06] dark:bg-black/40 dark:text-foreground/85"
                    )
                  : reportTlpBadgeClass(tlp as Sensitivity)
              )}
            >
              {tlp}
            </span>
          )}
        </div>
        <h1
          className={cn(
            "mt-4 break-all font-mono text-[22px] font-semibold leading-snug",
            theme.title
          )}
        >
          {title}
        </h1>
        <p className={cn("mt-1.5 text-[13px]", theme.muted)}>Generated {generatedLabel}</p>
      </header>

      {report.verdict && (
        <VerdictBanner
          verdict={report.verdict}
          theme={theme}
          themedPreview={themedPreview}
        />
      )}

      <section
        className={cn("mt-6 rounded-r-md border-l-4 px-4 py-3", theme.keyFinding)}
        aria-label="Key finding"
      >
        <p
          className={cn(
            "text-[10px] font-semibold uppercase tracking-[0.12em]",
            theme.muted
          )}
        >
          Key finding
        </p>
        <p className={cn("mt-1.5 text-[16px] font-semibold leading-snug", theme.body)}>
          {headline}
        </p>
      </section>

      {(report.briefSummary || (report.briefBullets?.length ?? 0) > 0) && (
        <section>
          <SectionTitle theme={theme}>Intel brief</SectionTitle>
          {report.briefSummary && (
            <p className={cn("mt-3 text-[15px] leading-relaxed", theme.body)}>
              {report.briefSummary}
            </p>
          )}
          {(report.briefBullets?.length ?? 0) > 0 && (
            <ul
              className={cn(
                "mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed",
                theme.bodySecondary
              )}
            >
              {report.briefBullets!.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {profileRows.length > 0 && (
        <section className="mt-2">
          <SectionTitle theme={theme}>Indicator profile</SectionTitle>
          <table className="mt-2 w-full border-collapse text-[13px]">
            <tbody>
              {profileRows.map((row) => (
                <tr key={row.label} className={cn("border", theme.tableBorder)}>
                  <th
                    className={cn(
                      "w-[34%] border px-3 py-2.5 text-left align-top font-semibold",
                      theme.tableBorder,
                      theme.tableLabel
                    )}
                  >
                    {row.label}
                  </th>
                  <td
                    className={cn(
                      "border px-3 py-2.5 align-top",
                      theme.tableBorder,
                      theme.tableCell,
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
          <SectionTitle theme={theme}>Maliciousness assessment</SectionTitle>
          {report.maliciousnessParagraph?.trim() && (
            <p className={cn("mt-3 text-[15px] leading-relaxed", theme.body)}>
              {report.maliciousnessParagraph}
            </p>
          )}
          {assessmentBullets.length > 0 && (
            <ul
              className={cn(
                "mt-3 list-disc space-y-1.5 pl-5 text-[14px] leading-relaxed",
                theme.bodySecondary
              )}
            >
              {assessmentBullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {rationaleLines.length > 0 && (
        <section>
          <SectionTitle theme={theme}>Per-evidence rationale</SectionTitle>
          <ul
            className={cn(
              "mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed",
              theme.bodySecondary
            )}
          >
            {rationaleLines.map((line) => (
              <li key={line} className="font-mono text-[12px]">
                {line}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(report.mitreTechniques?.length ?? 0) > 0 && (
        <AttackMappingSection techniques={report.mitreTechniques!} theme={theme} />
      )}

      {report.environmentParagraph?.trim() && (
        <section>
          <SectionTitle theme={theme}>Environment relationship</SectionTitle>
          <p className={cn("mt-3 text-[15px] leading-relaxed", theme.body)}>
            {report.environmentParagraph}
          </p>
        </section>
      )}

      {tableRows.length > 0 && (
        <section>
          <SectionTitle theme={theme}>Vendor observations</SectionTitle>
          <div className={cn("mt-2 overflow-hidden rounded-md border", theme.tableBorder)}>
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr
                  className={cn(
                    "text-left text-[10px] font-semibold uppercase tracking-[0.06em]",
                    theme.tableHead,
                    theme.tableHeadText
                  )}
                >
                  <th className={cn("border-b px-3 py-2.5", theme.tableBorder)}>Indicator</th>
                  <th className={cn("border-b px-3 py-2.5", theme.tableBorder)}>Type</th>
                  <th className={cn("border-b px-3 py-2.5", theme.tableBorder)}>
                    Source / finding
                  </th>
                  <th className={cn("border-b px-3 py-2.5 text-right", theme.tableBorder)}>
                    Last seen
                  </th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, index) => (
                  <tr
                    key={`${row.source}-${index}`}
                    className={cn(index % 2 === 1 && theme.tableAlt)}
                  >
                    <td
                      className={cn(
                        "border-t px-3 py-2.5 font-mono text-[12px] align-top",
                        theme.tableBorder,
                        theme.tableCell
                      )}
                    >
                      {row.indicator}
                    </td>
                    <td
                      className={cn(
                        "border-t px-3 py-2.5 align-top",
                        theme.tableBorder,
                        theme.bodySecondary
                      )}
                    >
                      {row.type}
                    </td>
                    <td
                      className={cn(
                        "border-t px-3 py-2.5 align-top",
                        theme.tableBorder,
                        theme.tableCell
                      )}
                    >
                      {row.source}
                    </td>
                    <td
                      className={cn(
                        "border-t px-3 py-2.5 text-right align-top tabular-nums",
                        theme.tableBorder,
                        theme.muted
                      )}
                    >
                      {row.lastObserved}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <footer className={cn("mt-10 border-t pt-3 text-[11px]", theme.footerBorder, theme.footer)}>
        Intellescope Lookup · External vendor enrichment only · Not for automated blocking
      </footer>
    </article>
  );
}
