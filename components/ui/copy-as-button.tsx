"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Copy as ▾" — a small dropdown that copies the current record in one of a few
 * formats. Format-agnostic: callers pass the format list, their labels, and a
 * `getContent(format)` that returns the string to write to the clipboard.
 */
export function CopyAsButton<Format extends string>({
  formats,
  labels,
  getContent,
  className,
}: {
  formats: Format[];
  labels: Record<Format, string>;
  getContent: (format: Format) => string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<Format | null>(null);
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

  async function copyAs(format: Format) {
    try {
      await navigator.clipboard.writeText(getContent(format));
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
        <span>{copied ? `Copied ${labels[copied]}` : "Copy as"}</span>
        <ChevronDown className="h-3 w-3 text-foreground/45" />
      </button>
      {open && (
        <ul
          role="menu"
          className="absolute right-0 top-[calc(100%+4px)] z-50 min-w-[9rem] overflow-hidden rounded-lg border border-foreground/10 bg-background py-1 shadow-xl"
        >
          {formats.map((format) => (
            <li key={format} role="none">
              <button
                type="button"
                role="menuitem"
                onClick={() => void copyAs(format)}
                className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-[13px] text-foreground/85 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
              >
                {labels[format]}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
