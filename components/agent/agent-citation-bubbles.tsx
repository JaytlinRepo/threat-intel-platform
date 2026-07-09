"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { citationBubbleLabel } from "@/lib/agent/citation-label";
import type { AgentWebCitation } from "@/lib/agent/types";
import { useLocale } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";

const COLLAPSE_THRESHOLD = 5;
const LABEL_MAX = 28;

function citationTooltip(citation: AgentWebCitation): string {
  return [citation.title, citation.snippet, citation.url].filter(Boolean).join("\n\n");
}

interface AgentCitationBubblesProps {
  citations: AgentWebCitation[];
  className?: string;
}

function CitationChip({ citation, index }: { citation: AgentWebCitation; index: number }) {
  return (
    <a
      href={citation.url}
      target="_blank"
      rel="noopener noreferrer"
      title={citationTooltip(citation)}
      className="inline-flex max-w-[9.5rem] items-center gap-0.5 rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-[#D6D8D8]/75 transition-colors hover:border-sky-400/20 hover:bg-sky-500/[0.08] hover:text-[#D6D8D8]/90"
    >
      <span className="min-w-0 truncate">{citationBubbleLabel(citation.title, LABEL_MAX)}</span>
      <ExternalLink className="h-2.5 w-2.5 shrink-0 text-[#D6D8D8]/40" aria-hidden />
    </a>
  );
}

export function AgentCitationBubbles({ citations, className }: AgentCitationBubblesProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(citations.length <= COLLAPSE_THRESHOLD);
  if (citations.length === 0) return null;

  const labels = citations.map((citation) => citationBubbleLabel(citation.title, LABEL_MAX));
  const needsCollapse = citations.length > COLLAPSE_THRESHOLD;
  const sourcesLabel =
    citations.length === 1
      ? t("citations.sourcesOne", { count: citations.length })
      : t("citations.sourcesMany", { count: citations.length });

  if (needsCollapse && !open) {
    const preview = labels.slice(0, 2).join(" · ");
    return (
      <div className={cn("mt-1.5 border-t border-white/[0.04] pt-1.5", className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="max-w-full text-left text-[10px] leading-snug text-[#D6D8D8]/42 hover:text-[#D6D8D8]/58"
        >
          <span className="text-[#D6D8D8]/35">▸ </span>
          {sourcesLabel} · {preview}
          {labels.length > 2 ? "…" : ""}
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mt-1.5",
        needsCollapse && "border-t border-white/[0.04] pt-1.5",
        className
      )}
    >
      {needsCollapse ? (
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mb-1 text-[10px] text-[#D6D8D8]/42 hover:text-[#D6D8D8]/58"
        >
          <span className="text-[#D6D8D8]/35">▾ </span>
          {sourcesLabel}
        </button>
      ) : null}
      <div className="flex min-w-0 flex-wrap gap-1">
        {citations.map((citation, index) => (
          <CitationChip key={`${citation.url}-${index}`} citation={citation} index={index} />
        ))}
      </div>
    </div>
  );
}
