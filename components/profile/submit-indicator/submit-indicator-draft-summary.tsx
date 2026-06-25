"use client";

import type { SubmissionDraft } from "@/lib/types";
import { Loader2 } from "lucide-react";

export function SubmitIndicatorDraftSummary({ draft }: { draft: SubmissionDraft }) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-5">
      <div className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/70">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Running vendor enrichment…
      </div>
      <dl className="mt-4 grid gap-2 text-[13px]">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-[#D6D8D8]/55">IOC</dt>
          <dd className="font-mono text-[#D6D8D8]">
            {draft.indicatorType} · {draft.value.trim()}
          </dd>
        </div>
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-[#D6D8D8]/55">TLP</dt>
          <dd className="font-mono text-[#D6D8D8]/80">{draft.sensitivity}</dd>
        </div>
      </dl>
    </div>
  );
}
