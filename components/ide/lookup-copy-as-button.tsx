"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import {
  buildLookupExport,
  formatLookupExport,
  LOOKUP_EXPORT_LABELS,
  type LookupExportFormat,
} from "@/lib/ide/lookup-export";
import type { LookupSessionWithVerdict } from "@/lib/ide/lookup-repository";
import { cn } from "@/lib/utils";

const FORMATS: LookupExportFormat[] = ["markdown", "csv", "stix"];

/** "Copy as ▾" — export the verdict + evidence as Markdown, CSV, or STIX 2.1. */
export function LookupCopyAsButton({
  session,
  className,
}: {
  session: LookupSessionWithVerdict;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<LookupExportFormat | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function copyAs(format: LookupExportFormat) {
    const data = buildLookupExport({
      value: session.normalizedValue,
      indicatorType: session.indicatorType,
      verdictChip: session.verdictChip,
      evidence: session.verdictEvidence,
      sources: session.verdictSources,
    });
    try {
      await navigator.clipboard.writeText(formatLookupExport(data, format));
      setCopied(format);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard unavailable */
    }
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={cn("relative inline-block", className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-md border border-foreground/15 px-2.5 py-1.5 text-[12px] font-medium text-foreground/75 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400/90" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
        <span>{copied ? `Copied ${LOOKUP_EXPORT_LABELS[copied]}` : "Copy as"}</span>
        <ChevronDown className="h-3 w-3 text-foreground/45" />
      </button>
      {open && (
        <ul
          role="menu"
          className="absolute right-0 top-[calc(100%+4px)] z-50 min-w-[9rem] overflow-hidden rounded-lg border border-foreground/10 bg-background py-1 shadow-xl"
        >
          {FORMATS.map((format) => (
            <li key={format} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyAs(format)}
                className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-[13px] text-foreground/85 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                {LOOKUP_EXPORT_LABELS[format]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
