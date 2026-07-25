"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { GitBranch, X } from "lucide-react";
import type { AssociationAlert } from "@/lib/association-alerts";
import { AssociationLinkContent } from "@/components/workbench/association-link-content";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";

export function AssociationLinkPopout({
  alert,
  onClose,
}: {
  alert: AssociationAlert;
  onClose: () => void;
}) {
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
      aria-label="Discovered association"
      className="fixed top-0 bottom-0 left-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 md:p-8"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(92vh,720px)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-foreground/[0.08] bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            <GitBranch className="h-3.5 w-3.5 text-foreground/65" />
            Hidden link
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <AssociationLinkContent alert={alert} />
        </div>
      </div>
    </div>,
    document.body
  );
}
