"use client";

import { useState } from "react";
import { BookOpen, ExternalLink } from "lucide-react";
import { ArticleReaderModal } from "./article-reader-modal";
import { citationBubbleLabel } from "@/lib/agent/citation-label";
import type { AgentWebCitation } from "@/lib/agent/types";
import { useLocale } from "@/components/i18n/locale-provider";
import { cn } from "@/lib/utils";

const COLLAPSE_AT = 2;
const LABEL_MAX = 28;

function citationTooltip(
  citation: AgentWebCitation,
  feedLibraryTooltip: string
): string {
  const lines = [
    citation.origin === "feed_library" ? feedLibraryTooltip : null,
    citation.title,
    citation.snippet,
    citation.url,
  ].filter(Boolean);
  return lines.join("\n\n");
}

interface AgentCitationBubblesProps {
  citations: AgentWebCitation[];
  className?: string;
}

function CitationChip({
  citation,
  feedLabel,
  feedTooltip,
}: {
  citation: AgentWebCitation;
  feedLabel: string;
  feedTooltip: string;
}) {
  const isFeedLibrary = citation.origin === "feed_library";
  // Vendor pages (ThreatFox / VT / OTX …) aren't articles — open them directly
  // instead of the in-app reader.
  const isVendor = citation.origin === "vendor";
  const [reader, setReader] = useState(false);

  const chipClass = cn(
    "inline-flex max-w-[11rem] items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] transition-colors",
    isFeedLibrary
      ? "border-sky-400/25 bg-sky-500/[0.08] text-foreground/85 hover:border-sky-400/40 hover:bg-sky-500/[0.12]"
      : "border-foreground/12 bg-foreground/[0.03] text-foreground/75 hover:border-sky-400/20 hover:bg-sky-500/[0.08] hover:text-foreground/90"
  );
  const inner = (
    <>
      {isFeedLibrary ? <span className="shrink-0 text-sky-300/80">{feedLabel}</span> : null}
      <span className="min-w-0 truncate">{citationBubbleLabel(citation.title, LABEL_MAX)}</span>
      {isVendor ? (
        <ExternalLink className="h-2.5 w-2.5 shrink-0 text-foreground/40" aria-hidden />
      ) : (
        <BookOpen className="h-2.5 w-2.5 shrink-0 text-foreground/40" aria-hidden />
      )}
    </>
  );

  if (isVendor) {
    // Vendor sources render as a plain text link, not a chip.
    return (
      <a
        href={citation.url}
        target="_blank"
        rel="noopener noreferrer"
        title={citationTooltip(citation, feedTooltip)}
        className="inline-flex max-w-[11rem] items-center gap-0.5 text-[11px] text-foreground/55 underline decoration-foreground/25 underline-offset-2 transition-colors hover:text-foreground/85"
      >
        <span className="min-w-0 truncate">{citationBubbleLabel(citation.title, LABEL_MAX)}</span>
        <ExternalLink className="h-2.5 w-2.5 shrink-0 text-foreground/40" aria-hidden />
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setReader(true)}
        title={citationTooltip(citation, feedTooltip)}
        className={chipClass}
      >
        {inner}
      </button>
      {reader && (
        <ArticleReaderModal
          url={citation.url}
          title={citation.title}
          onClose={() => setReader(false)}
        />
      )}
    </>
  );
}

export function AgentCitationBubbles({ citations, className }: AgentCitationBubblesProps) {
  const { t } = useLocale();
  const needsCollapse = citations.length >= COLLAPSE_AT;
  const [open, setOpen] = useState(!needsCollapse);
  if (citations.length === 0) return null;

  const feedLibraryCount = citations.filter(
    (citation) => citation.origin === "feed_library"
  ).length;
  const labels = citations.map((citation) => citationBubbleLabel(citation.title, LABEL_MAX));
  const sourcesLabel =
    citations.length === 1
      ? t("citations.sourcesOne", { count: citations.length })
      : t("citations.sourcesMany", { count: citations.length });
  const feedLibraryLabel =
    feedLibraryCount === 0
      ? null
      : feedLibraryCount === 1
        ? t("citations.fromFeedLibraryOne", { count: feedLibraryCount })
        : t("citations.fromFeedLibraryMany", { count: feedLibraryCount });
  const feedChip = t("citations.feedLibraryChip");
  const feedTooltip = t("citations.feedLibraryTooltip");

  if (needsCollapse && !open) {
    const preview = labels.slice(0, 2).join(" · ");
    return (
      <div className={cn("mt-1.5 border-t border-foreground/10 pt-1.5", className)}>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="max-w-full text-left text-[10px] leading-snug text-foreground/42 hover:text-foreground/58"
        >
          <span className="text-foreground/35">▸ </span>
          {sourcesLabel}
          {feedLibraryLabel ? (
            <>
              {" · "}
              <span className="text-sky-300/70">{feedLibraryLabel}</span>
            </>
          ) : null}{" "}
          · {preview}
          {labels.length > 2 ? "…" : ""}
        </button>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "mt-1.5",
        needsCollapse && "border-t border-foreground/10 pt-1.5",
        className
      )}
    >
      {needsCollapse ? (
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mb-1 text-[10px] text-foreground/42 hover:text-foreground/58"
        >
          <span className="text-foreground/35">▾ </span>
          {sourcesLabel}
          {feedLibraryLabel ? (
            <>
              {" · "}
              <span className="text-sky-300/70">{feedLibraryLabel}</span>
            </>
          ) : null}
        </button>
      ) : null}
      <div className="flex min-w-0 flex-wrap gap-1">
        {citations.map((citation, index) => (
          <CitationChip
            key={`${citation.url}-${index}`}
            citation={citation}
            feedLabel={feedChip}
            feedTooltip={feedTooltip}
          />
        ))}
      </div>
    </div>
  );
}
