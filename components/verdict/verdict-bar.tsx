"use client";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bucketColor, cn, pct } from "@/lib/utils";
import { bucketFromScore, bucketLabel } from "@/lib/scoring";
import type { Verdict } from "@/lib/types";
import { AlertTriangle, ShieldOff } from "lucide-react";

export function VerdictBar({ verdict, compact = false }: { verdict: Verdict; compact?: boolean }) {
  const bucket = bucketFromScore(verdict.score);
  const label = bucketLabel(bucket);

  if (compact) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs", bucketColor(bucket))}>
            <span className="font-mono font-semibold tabular-nums">{verdict.score.toFixed(0)}</span>
            <span className="text-[10px] uppercase tracking-wider opacity-70">±{((verdict.uncertaintyHigh - verdict.uncertaintyLow) / 2).toFixed(0)}</span>
            <span className="text-[10px] opacity-60">·</span>
            <span className="text-[10px] opacity-70">{pct(verdict.completeness)} complete</span>
          </div>
        </TooltipTrigger>
        <TooltipContent>
          {label} · {verdict.score.toFixed(0)} ({verdict.uncertaintyLow.toFixed(0)}–{verdict.uncertaintyHigh.toFixed(0)}) · completeness {pct(verdict.completeness)}
        </TooltipContent>
      </Tooltip>
    );
  }

  // Full bar layout
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-2">
        <div>
          <div className="stat-label">Verdict</div>
          <div className="flex items-baseline gap-2">
            <span className="stat-num">{verdict.score.toFixed(0)}</span>
            <span className="text-xs text-muted-foreground">
              ({verdict.uncertaintyLow.toFixed(0)}–{verdict.uncertaintyHigh.toFixed(0)})
            </span>
          </div>
          <span className={cn("inline-block mt-1 rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wider", bucketColor(bucket))}>
            {label}
          </span>
        </div>
        <div className="text-right">
          <div className="stat-label">Completeness</div>
          <div className="stat-num">{pct(verdict.completeness)}</div>
          {verdict.flaggedLowConfidence && (
            <div className="mt-1 inline-flex items-center gap-1 text-[10px] text-amber-400">
              <AlertTriangle className="h-3 w-3" />
              flagged low confidence
            </div>
          )}
        </div>
      </div>
      {/* The score bar with uncertainty band */}
      <div className="relative h-3 w-full rounded-full bg-muted/60 overflow-hidden">
        <div
          className="absolute h-full bg-muted-foreground/30"
          style={{ left: `${verdict.uncertaintyLow}%`, width: `${verdict.uncertaintyHigh - verdict.uncertaintyLow}%` }}
        />
        <div
          className={cn(
            "absolute top-0 h-full w-0.5",
            bucket === "critical" ? "bg-sev-critical" :
            bucket === "high" ? "bg-sev-high" :
            bucket === "medium" ? "bg-sev-medium" :
            bucket === "low" ? "bg-sev-low" :
            bucket === "benign" ? "bg-sev-benign" : "bg-sev-unknown"
          )}
          style={{ left: `${verdict.score}%` }}
        />
        {/* tick marks */}
        {[0, 25, 50, 75, 100].map((t) => (
          <div key={t} className="absolute top-0 h-full w-px bg-border/40" style={{ left: `${t}%` }} />
        ))}
      </div>
      <div className="flex justify-between text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>benign</span><span>low</span><span>medium</span><span>high</span><span>critical</span>
      </div>
    </div>
  );
}

export function MassScannerBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-300">
      <ShieldOff className="h-3 w-3" />
      Confirmed mass scanner
    </span>
  );
}
