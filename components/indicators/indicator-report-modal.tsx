"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileDown, FileJson, FileText, X } from "lucide-react";
import { TLP_OPTIONS } from "@/components/profile/submit-indicator/submit-indicator-shared";
import { Button } from "@/components/ui/button";
import { IndicatorReportPreview } from "@/components/indicators/indicator-report-preview";
import { IndicatorReportShareButton } from "@/components/indicators/indicator-report-share-button";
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
  reportSensitivityFromReport,
  withReportSensitivity,
  type IndicatorReportRecord,
  type ReportAudience,
} from "@/lib/indicator-report";
import { REPORT_AUDIENCE_OPTIONS, projectReportForAudience } from "@/lib/report/audience";
import { downloadIndicatorReportPdf } from "@/lib/report-pdf";
import type { Sensitivity } from "@/lib/types";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";
import { buildStixBundle, stixBundleFilename } from "@/lib/report/stix-bundle";
import { buildNavigatorLayer, navigatorLayerFilename } from "@/lib/report/attack-navigator";

export function IndicatorReportModal({
  record,
  onClose,
}: {
  record: IndicatorReportRecord;
  onClose: () => void;
}) {
  const initialSensitivity =
    reportSensitivityFromReport(record.payload) ?? "TLP:AMBER";
  const [sensitivity, setSensitivity] = useState<Sensitivity>(initialSensitivity);
  const [audience, setAudience] = useState<ReportAudience>("full");

  useEffect(() => {
    setSensitivity(reportSensitivityFromReport(record.payload) ?? "TLP:AMBER");
  }, [record]);

  const displayReport = useMemo(() => {
    const withTlp = withReportSensitivity(record.payload, sensitivity);
    return projectReportForAudience(withTlp, audience);
  }, [record.payload, sensitivity, audience]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  function handleDownloadDoc() {
    downloadFile(
      indicatorReportFilename(displayReport, "doc"),
      indicatorReportDoc(displayReport),
      "application/msword"
    );
  }

  function handleDownloadPdf() {
    // Direct PDF download (print-ready). Print dialog remains available via browser.
    downloadIndicatorReportPdf(displayReport);
  }

  function handlePrint() {
    openIndicatorReportPdf(displayReport);
  }

  function handleDownloadMarkdown() {
    downloadFile(
      indicatorReportFilename(displayReport, "md"),
      indicatorReportMarkdown(displayReport),
      "text/markdown;charset=utf-8"
    );
  }

  function handleDownloadStix() {
    downloadFile(
      stixBundleFilename(displayReport),
      JSON.stringify(buildStixBundle(displayReport), null, 2),
      "application/json"
    );
  }

  function handleDownloadNavigator() {
    downloadFile(
      navigatorLayerFilename(displayReport),
      JSON.stringify(buildNavigatorLayer(displayReport), null, 2),
      "application/json"
    );
  }

  const hasTechniques = (displayReport.mitreTechniques?.length ?? 0) > 0;
  const audienceBlurb =
    REPORT_AUDIENCE_OPTIONS.find((option) => option.id === audience)?.blurb ?? "";

  if (typeof window === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Indicator report"
      className="fixed top-0 bottom-0 left-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 md:p-5"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(96vh,1100px)] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-foreground/[0.08] bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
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
                value={sensitivity}
                onValueChange={(value) => setSensitivity(value as Sensitivity)}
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
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadPdf}
                title="Download a print-ready PDF"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handlePrint}
                title="Open the system print dialog"
              >
                <FileDown className="h-3.5 w-3.5" />
                Print
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadDoc}>
                <FileDown className="h-3.5 w-3.5" />
                Word
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadMarkdown}
                title="Download Markdown for tickets or Confluence"
              >
                <FileDown className="h-3.5 w-3.5" />
                Markdown
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadStix}
                title="Download a STIX 2.1 bundle (machine-readable IOCs)"
              >
                <FileJson className="h-3.5 w-3.5" />
                STIX
              </Button>
              {hasTechniques && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadNavigator}
                  title="Download a MITRE ATT&CK Navigator layer"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  ATT&CK
                </Button>
              )}
              {displayReport.indicatorType && displayReport.indicatorValue && (
                <IndicatorReportShareButton
                  indicatorId={record.indicatorId}
                  indicatorType={displayReport.indicatorType}
                  indicatorValue={displayReport.indicatorValue}
                  report={displayReport}
                  sensitivity={sensitivity}
                />
              )}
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
        <div className="min-h-0 flex-1 overflow-y-auto">
          <IndicatorReportPreview report={displayReport} />
        </div>
      </div>
    </div>,
    document.body
  );
}
