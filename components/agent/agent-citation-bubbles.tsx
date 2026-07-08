"use client";

import { ExternalLink } from "lucide-react";
import type { AgentWebCitation } from "@/lib/agent/types";
import { cn } from "@/lib/utils";

function citationBubbleLabel(title: string): string {
  const genericSegments = new Set([
    "open web",
    "threat reports",
    "analyst reports",
    "group search",
    "pulses",
    "community verdicts",
  ]);

  if (title.includes("·")) {
    const [left, right] = title.split("·").map((part) => part.trim());
    const leftLower = left?.toLowerCase() ?? "";
    if (left && left.length <= 28 && !genericSegments.has(leftLower)) {
      return left.length > 42 ? `${left.slice(0, 39)}…` : left;
    }
    const segment = right ?? left ?? title;
    const withoutParen = segment.replace(/\s*\([^)]*\)\s*$/, "").trim();
    const label = withoutParen || segment || title;
    return label.length > 42 ? `${label.slice(0, 39)}…` : label;
  }

  const withoutParen = title.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const label = withoutParen || title;
  return label.length > 42 ? `${label.slice(0, 39)}…` : label;
}

function citationTooltip(citation: AgentWebCitation): string {
  return [citation.title, citation.snippet, citation.url].filter(Boolean).join("\n\n");
}

interface AgentCitationBubblesProps {
  citations: AgentWebCitation[];
  className?: string;
}

export function AgentCitationBubbles({ citations, className }: AgentCitationBubblesProps) {
  if (citations.length === 0) return null;

  return (
    <div className={cn("mt-2 flex min-w-0 flex-wrap gap-1.5", className)}>
      {citations.map((citation, index) => (
        <a
          key={`${citation.url}-${index}`}
          href={citation.url}
          target="_blank"
          rel="noopener noreferrer"
          title={citationTooltip(citation)}
          className="inline-flex max-w-full items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-[#D6D8D8]/82 transition-colors hover:border-sky-400/25 hover:bg-sky-500/10 hover:text-[#D6D8D8]"
        >
          <span className="min-w-0 truncate">{citationBubbleLabel(citation.title)}</span>
          <ExternalLink className="h-3 w-3 shrink-0 text-[#D6D8D8]/45" aria-hidden />
        </a>
      ))}
    </div>
  );
}
