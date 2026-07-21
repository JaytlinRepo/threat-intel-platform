"use client";
import { useSourcesMap, useStore } from "@/lib/store";
import { claimTypeLabel } from "@/lib/verdict-display";
import { parseSourceDocumentArtifactRef } from "@/lib/source-document";
import type { Evidence } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { SourcePill } from "@/components/design-system";
import { relativeTime } from "@/lib/utils";
import { FileText, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export function EvidenceList({
  evidence,
  relaxed = false,
}: {
  evidence: Evidence[];
  relaxed?: boolean;
}) {
  const sources = useSourcesMap();
  const sourceDocuments = useStore((s) => s.sourceDocuments);
  const sorted = [...evidence].sort((a, b) => (b.observedAt > a.observedAt ? 1 : -1));

  if (sorted.length === 0) {
    return <div className="text-xs text-muted-foreground">No evidence recorded.</div>;
  }

  return (
    <ul className="divide-y divide-border/60">
      {sorted.map((e) => {
        const src = sources[e.sourceId];
        const documentId = parseSourceDocumentArtifactRef(e.rawArtifactRef);
        const document = documentId
          ? sourceDocuments.find((doc) => doc.id === documentId)
          : undefined;
        return (
          <li key={e.id} className={cn("py-3 first:pt-0 last:pb-0", relaxed && "py-4")}>
            <div className="flex items-start gap-3">
              <div className="mt-1 shrink-0">
                {signalDot(e.signal)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13px] text-foreground/85">{claimTypeLabel(e.claimType)}</span>
                  {src ? (
                    <SourcePill
                      name={src.name}
                      category={src.category}
                      reliability={src.reliability}
                      isInternal={src.category === "internal"}
                    />
                  ) : (
                    <Badge variant="outline" className="text-[12px]">{e.sourceId}</Badge>
                  )}
                  {e.isTransitive && (
                    <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 text-[12px]">
                      transitive via {e.bridgingEntityId}
                    </Badge>
                  )}
                  <span className="text-[13px] text-foreground/70">{relativeTime(e.observedAt)}</span>
                  {Number.isFinite(e.sourceConfidence) && (
                    <span
                      title="How sure this source is of this specific claim (separate from the source's overall reliability shown on the pill)."
                      className="ml-auto font-mono tabular-nums text-[13px] text-foreground/70"
                    >
                      confidence {(e.sourceConfidence * 100).toFixed(0)}%
                    </span>
                  )}
                </div>
                <p className={cn("mt-1 text-sm leading-snug", relaxed && "text-[15px] leading-relaxed")}>
                  {e.claimValue}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
                  <span className={cn("font-medium", signalTextClass(e.signal))}>
                    {signalLabel(e.signal)}
                  </span>
                  {document && (
                    <span className="inline-flex items-center gap-1 text-foreground/75">
                      <FileText className="h-3 w-3 shrink-0" />
                      <span className="font-mono">{document.filename}</span>
                    </span>
                  )}
                  {!document && e.rawArtifactRef && (
                    <span
                      className="inline-flex items-center gap-1"
                      title={e.rawArtifactRef}
                    >
                      <FileText className="h-3 w-3 shrink-0" />
                      <span className="font-mono">{e.rawArtifactRef}</span>
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1"
                    title={`evidence id ${e.id}`}
                  >
                    <FileText className="h-3 w-3 shrink-0" />
                    <span className="font-mono">{shortenEvidenceId(e.id)}</span>
                  </span>
                  {e.chainOfCustody.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" />
                      chain of custody · {e.chainOfCustody.length}{" "}
                      {e.chainOfCustody.length === 1 ? "entry" : "entries"}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function signalDot(signal: Evidence["signal"]) {
  const map = {
    supporting: "bg-emerald-400",
    contradicting: "bg-red-400",
    neutral: "bg-muted-foreground/50",
  } as const;
  return (
    <span
      className={`block h-2 w-2 rounded-full ${map[signal]}`}
      role="img"
      aria-label={signalLabel(signal)}
      title={signalLabel(signal)}
    />
  );
}

/** Vendor-materialized ids can run 60+ chars and swamp the row; show a stable
 *  head + tail so it stays a recognizable, copyable-on-hover handle. */
function shortenEvidenceId(id: string): string {
  if (id.length <= 24) return id;
  return `${id.slice(0, 16)}…${id.slice(-4)}`;
}

/** Plain-language meaning of a claim's signal — what it does to the assessment. */
function signalLabel(signal: Evidence["signal"]): string {
  if (signal === "supporting") return "Supports the assessment";
  if (signal === "contradicting") return "Disputes the assessment";
  return "Adds context";
}

function signalTextClass(signal: Evidence["signal"]): string {
  if (signal === "supporting") return "text-emerald-600 dark:text-emerald-400";
  if (signal === "contradicting") return "text-red-600 dark:text-red-400";
  return "text-muted-foreground";
}
