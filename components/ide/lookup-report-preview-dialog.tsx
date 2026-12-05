"use client";

import { useEffect, useMemo, useState } from "react";
import { FileDown, FileJson, FileText, X } from "lucide-react";
import { LookupShareButton } from "@/components/ide/lookup-share-button";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { downloadFile } from "@/lib/export";
import {
  indicatorReportDoc,
  indicatorReportFilename,
  indicatorReportMarkdown,
  openIndicatorReportPdf,
  type IndicatorReport,
  type ReportAudience,
} from "@/lib/indicator-report";
import { REPORT_AUDIENCE_OPTIONS, projectReportForAudience } from "@/lib/report/audience";
import { downloadIndicatorReportPdf } from "@/lib/report-pdf";
import { buildNavigatorLayer, navigatorLayerFilename } from "@/lib/report/attack-navigator";
import { buildStixBundle, stixBundleFilename } from "@/lib/report/stix-bundle";
import type { Sensitivity } from "@/lib/types";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";

export function LookupReportPreviewDialog({
  report,
  reportSensitivity,
  sessionId,
  onSensitivityChange,
  onClose,
}: {
  report: IndicatorReport;
  reportSensitivity: Sensitivity;
  sessionId: string;
  onSensitivityChange: (value: Sensitivity) => void;
  onClose: () => void;
}) {
  const [audience, setAudience] = useState<ReportAudience>("full");
  const displayReport = useMemo(
    () => projectReportForAudience(report, audience),
    [report, audience]
  );
  const audienceBlurb =
    REPORT_AUDIENCE_OPTIONS.find((option) => option.id === audience)?.blurb ?? "";

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Indicator report preview"
      className="fixed bottom-0 left-0 top-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm md:p-5"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(96vh,1100px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent text-foreground shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 flex-col gap-2 border-b border-foreground/10 px-4 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
                <FileText className="h-3.5 w-3.5 text-violet-600 dark:text-violet-300/80" />
                Indicator report
              </div>
              <Select
                value={audience}
                onValueChange={(value) => setAudience(value as ReportAudience)}
              >
                <SelectTrigger
                  className="h-8 w-[9.5rem] border-foreground/15 bg-foreground/[0.03] text-[12px]"
                  aria-label="Report audience"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPORT_AUDIENCE_OPTIONS.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={reportSensitivity}
                onValueChange={(value) => onSensitivityChange(value as Sensitivity)}
              >
                <SelectTrigger
                  className="h-8 w-[10.5rem] border-foreground/15 bg-foreground/[0.03] text-[12px] font-mono"
                  aria-label="Report TLP marking"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TLP_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <span className="font-mono">{opt.label}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadIndicatorReportPdf(displayReport)}
                title="Download a print-ready PDF"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => openIndicatorReportPdf(displayReport)}
                title="Open the system print dialog"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <FileDown className="h-3.5 w-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    indicatorReportFilename(displayReport, "doc"),
                    indicatorReportDoc(displayReport),
                    "application/msword"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <FileDown className="h-3.5 w-3.5" />
                Word
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    indicatorReportFilename(displayReport, "md"),
                    indicatorReportMarkdown(displayReport),
                    "text/markdown;charset=utf-8"
                  )
                }
                title="Download Markdown for tickets or Confluence"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <FileDown className="h-3.5 w-3.5" />
                Markdown
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    stixBundleFilename(displayReport),
                    JSON.stringify(buildStixBundle(displayReport), null, 2),
                    "application/json"
                  )
                }
                title="Download a STIX 2.1 bundle (machine-readable IOCs)"
                className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <FileJson className="h-3.5 w-3.5" />
                STIX
              </button>
              {(displayReport.mitreTechniques?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      navigatorLayerFilename(displayReport),
                      JSON.stringify(buildNavigatorLayer(displayReport), null, 2),
                      "application/json"
                    )
                  }
                  title="Download a MITRE ATT&CK Navigator layer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-3 py-1.5 text-[13px] text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  ATT&amp;CK
                </button>
              )}
              <LookupShareButton
                sessionId={sessionId}
                sensitivity={reportSensitivity}
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close report preview"
                className="rounded-md p-1.5 text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {audienceBlurb ? (
            <p className="text-[12px] text-foreground/55">{audienceBlurb}</p>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-card">
          <div className="mx-auto w-full max-w-5xl">
            <IndicatorReportPreview report={displayReport} />
          </div>
        </div>
      </div>
    </div>
  );
}
