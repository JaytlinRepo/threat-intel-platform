"use client";

// Quick-look modal — opens the IndicatorDetailPanel in a centered overlay so
// the analyst can peek at an indicator without leaving the current surface.
// Click anywhere outside, press ESC, or hit the close button to dismiss. A
// "Open full view" link in the header is the escape hatch when a quick peek
// turns into real work.

import { useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, X } from "lucide-react";
import { IndicatorDetailPanel } from "@/components/workbench/indicator-detail-panel";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";

export interface IndicatorQuickLookProps {
  indicatorId: string;
  onClose: () => void;
}

export function IndicatorQuickLook({ indicatorId, onClose }: IndicatorQuickLookProps) {
  const router = useRouter();
  const fullHref = `/workbench/indicators/${indicatorId}`;

  // ESC to dismiss + body scroll lock while open. Both lifted into one effect
  // so the cleanup pairs naturally on unmount.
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

  if (typeof window === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Indicator quick look"
      className="fixed top-0 bottom-0 left-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm p-6 md:p-10"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-xl border border-foreground/[0.08] bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2.5">
          <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Quick look
          </div>
          <div className="flex items-center gap-3">
            <Link
              href={fullHref}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
                  onClose();
                  return;
                }
                e.preventDefault();
                onClose();
                router.push(fullHref);
              }}
              className="inline-flex items-center gap-1 text-[13px] text-foreground/85 hover:text-foreground hover:underline underline-offset-2"
            >
              Open full view
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        <IndicatorDetailPanel id={indicatorId} />
      </div>
    </div>,
    document.body
  );
}
