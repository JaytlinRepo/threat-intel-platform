"use client";
import { useSourcesMap } from "@/lib/store";
import type { Evidence } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { SourcePill } from "@/components/design-system";
import { relativeTime } from "@/lib/utils";
import { ChevronRight, FileText, Lock } from "lucide-react";

export function EvidenceList({ evidence }: { evidence: Evidence[] }) {
  const sources = useSourcesMap();
  const sorted = [...evidence].sort((a, b) => (b.observedAt > a.observedAt ? 1 : -1));

  if (sorted.length === 0) {
    return <div className="text-xs text-muted-foreground">No evidence recorded.</div>;
  }

  return (
    <ul className="divide-y divide-border/60">
      {sorted.map((e) => {
        const src = sources[e.sourceId];
        return (
          <li key={e.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex items-start gap-3">
              <div className="mt-1 shrink-0">
                {signalDot(e.signal)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-[#D6D8D8]/55">{e.claimType}</span>
                  {src ? (
                    <SourcePill
                      name={src.name}
                      category={src.category}
                      reliability={src.reliability}
                      isInternal={src.category === "internal"}
                    />
                  ) : (
                    <Badge variant="outline" className="text-[10px]">{e.sourceId}</Badge>
                  )}
                  {e.isTransitive && (
                    <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 text-[10px]">
                      transitive via {e.bridgingEntityId}
                    </Badge>
                  )}
                  <span className="text-[11px] text-[#D6D8D8]/55">{relativeTime(e.observedAt)}</span>
                  <span className="ml-auto font-mono tabular-nums text-[11px] text-[#D6D8D8]/55">
                    src conf {(e.sourceConfidence * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="mt-1 text-sm leading-snug">{e.claimValue}</p>
                <div className="mt-1.5 flex items-center gap-3 text-[10px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <FileText className="h-3 w-3" />
                    evidence_id <span className="mono">{e.id}</span>
                  </span>
                  {e.chainOfCustody.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3" />
                      chain of custody · {e.chainOfCustody.length} entries
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <ChevronRight className="h-3 w-3" />
                    immutable · append-only
                  </span>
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
  return <span className={`block h-2 w-2 rounded-full ${map[signal]}`} />;
}
