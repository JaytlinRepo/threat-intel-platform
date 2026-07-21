"use client";

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { X } from "lucide-react";

const DISMISS_KEY = "tg:intelligence-preview-banner";

export function IntelligencePreviewBanner() {
  const previewActive = useStore((s) => s.intelligencePreviewActive);
  const loadDemoDataset = useStore((s) => s.loadDemoDataset);
  const [dismissed, setDismissed] = useState(
    () => typeof window !== "undefined" && sessionStorage.getItem(DISMISS_KEY) === "1"
  );

  const show = useMemo(() => previewActive && !dismissed, [previewActive, dismissed]);

  if (!show) return null;

  function dismiss() {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-400/[0.06] px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-foreground">Sample intelligence loaded</p>
        <p className="mt-0.5 text-[12px] text-foreground/70">
          Threat actors, clusters, sources, and requirements are populated with preview data so
          you can explore this section. Connect integrations or submit indicators to replace it
          with live intel.
        </p>
        <button
          type="button"
          onClick={() => loadDemoDataset()}
          className="mt-1.5 text-[12px] text-sky-200/90 underline-offset-2 hover:underline"
        >
          Load full demo dataset instead
        </button>
      </div>
      <button
        type="button"
        onClick={dismiss}
        className="shrink-0 rounded-md p-1 text-foreground/65 hover:bg-foreground/[0.04] hover:text-foreground"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
