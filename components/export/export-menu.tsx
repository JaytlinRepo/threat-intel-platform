"use client";

// ExportMenu — a compact dropdown that lets analysts pull the current result
// set out of the platform. Used from search and the indicators inventory.
//
// What it does:
//   · CSV  — UTF-8 with BOM so Excel auto-detects encoding correctly
//   · Excel — HTML-table dressed as application/vnd.ms-excel; opens natively
//             in Excel / Numbers / Sheets with column structure preserved
//
// Every export is audit-logged so the customer can see "who exported what"
// per §7.7 — the audit log is the customer's, exports leave the platform.

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import {
  type ExportColumn,
  dateStampedFilename,
  downloadFile,
  toCSV,
  toExcelHTML,
} from "@/lib/export";
import { ChevronDown, Download, FileJson, FileSpreadsheet, FileText } from "lucide-react";
import type { Evidence, Indicator, Source, ThreatGroup } from "@/lib/types";
import { stixBundleJson } from "@/lib/stix/bundle";

interface ExportMenuProps<Row> {
  rows: Row[];
  columns: ExportColumn<Row>[];
  /** Used for the filename stem + audit-log resource id. */
  filenameStem: string;
  /** Used for the Excel sheet name. */
  sheetName: string;
  /** Optional inline label override — defaults to "Export". */
  label?: string;
  /** Optional resource kind reported to audit log (default "indicator"). */
  auditResourceKind?: string;
  /** When set, adds STIX 2.1 bundle export for indicator rows. */
  stixExport?: {
    indicators: Indicator[];
    evidence: Evidence[];
    sources: Record<string, Source>;
    threatGroups: ThreatGroup[];
  };
}

export function ExportMenu<Row>({
  rows,
  columns,
  filenameStem,
  sheetName,
  label = "Export",
  auditResourceKind = "indicator",
  stixExport,
}: ExportMenuProps<Row>) {
  const [open, setOpen] = useState(false);
  const appendAudit = useStore((s) => s.appendAudit);
  const currentUserId = useStore((s) => s.currentUserId);
  const ref = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  function logExport(format: string) {
    appendAudit({
      actorId: currentUserId,
      actorKind: "user",
      action: "indicator.read",
      resourceKind: auditResourceKind,
      resourceId: `${filenameStem}:${rows.length}`,
      justification: `Export ${format} · ${rows.length} rows`,
    });
  }

  function handleCSV() {
    const csv = toCSV(rows, columns);
    downloadFile(dateStampedFilename(filenameStem, "csv"), csv, "text/csv;charset=utf-8");
    logExport("csv");
    setOpen(false);
  }

  function handleExcel() {
    const html = toExcelHTML(rows, columns, sheetName);
    downloadFile(dateStampedFilename(filenameStem, "xls"), html, "application/vnd.ms-excel");
    logExport("excel");
    setOpen(false);
  }

  function handleStix() {
    if (!stixExport) return;
    const json = stixBundleJson({
      indicators: stixExport.indicators,
      evidence: stixExport.evidence,
      sources: stixExport.sources,
      threatGroups: stixExport.threatGroups,
    });
    downloadFile(dateStampedFilename(filenameStem, "json"), json, "application/stix+json;version=2.1");
    logExport("stix-2.1");
    setOpen(false);
  }

  const disabled = rows.length === 0;

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => !disabled && setOpen((v) => !v)}
        disabled={disabled}
        className={
          "inline-flex items-center gap-1.5 rounded-md border bg-transparent px-3 py-1.5 text-[13px] transition-colors " +
          (disabled
            ? "border-foreground/5 text-foreground/55 cursor-not-allowed"
            : "border-foreground/10 text-foreground/85 hover:border-foreground/25 hover:text-foreground")
        }
        aria-haspopup="menu"
        aria-expanded={open}
        title={disabled ? "Nothing to export" : `Export ${rows.length} row${rows.length === 1 ? "" : "s"}`}
      >
        <Download className="h-3 w-3" />
        {label}
        {!disabled && (
          <span className="font-mono tabular-nums text-[12px] text-foreground/60">
            {rows.length}
          </span>
        )}
        <ChevronDown className={"h-3 w-3 transition-transform " + (open ? "rotate-180" : "")} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1.5 w-64 overflow-hidden rounded-xl border border-foreground/15 bg-[#0c0e12] shadow-xl"
        >
          <div className="border-b border-foreground/10 px-3 py-2">
            <div className="text-[12px] uppercase tracking-widest text-foreground/70">
              Export {rows.length} row{rows.length === 1 ? "" : "s"}
            </div>
            <p className="mt-0.5 text-[12px] leading-snug text-foreground/70">
              Audit-logged. Customer-owned data leaves the tenant.
            </p>
          </div>
          <ul>
            <li>
              <button
                onClick={handleCSV}
                className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-foreground/[0.04]"
              >
                <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
                <div>
                  <div className="text-[14px] font-medium text-foreground">CSV</div>
                  <div className="text-[12px] text-foreground/70">
                    UTF-8 with BOM · opens cleanly in Excel / Numbers / Sheets
                  </div>
                </div>
              </button>
            </li>
            <li>
              <button
                onClick={handleExcel}
                className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-foreground/[0.04]"
              >
                <FileSpreadsheet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
                <div>
                  <div className="text-[14px] font-medium text-foreground">Excel (.xls)</div>
                  <div className="text-[12px] text-foreground/70">
                    Pre-formatted columns with the headers as a sheet
                  </div>
                </div>
              </button>
            </li>
            {stixExport && (
              <li>
                <button
                  onClick={handleStix}
                  className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-foreground/[0.04]"
                >
                  <FileJson className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/70" />
                  <div>
                    <div className="text-[14px] font-medium text-foreground">STIX 2.1 bundle</div>
                    <div className="text-[12px] text-foreground/70">
                      Interoperable JSON for TAXII clients and peer TIPs
                    </div>
                  </div>
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
