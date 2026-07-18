"use client";

import type { SubmissionDraft } from "@/lib/types";
import { BRAND_PANEL_CLASS } from "@/components/design-system/brand-surface";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

export function SubmitIndicatorDraftSummary({ draft }: { draft: SubmissionDraft }) {
  return (
    <div className={cn(BRAND_PANEL_CLASS, "p-5")}>
      <div className="flex items-center gap-2 text-[13px] text-foreground/70">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Running vendor enrichment…
      </div>
      <dl className="mt-4 grid gap-2 text-[13px]">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-foreground/55">IOC</dt>
          <dd className="font-mono text-foreground">
            {draft.indicatorType} · {draft.value.trim()}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-foreground/55">TLP</dt>
          <dd className="font-mono text-foreground/80">{draft.sensitivity}</dd>
        </div>
      </dl>
    </div>
  );
}
