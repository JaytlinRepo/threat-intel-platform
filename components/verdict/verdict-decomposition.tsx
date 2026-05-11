"use client";
import { useStore } from "@/lib/store";
import type { Verdict } from "@/lib/types";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function VerdictDecomposition({ verdict }: { verdict: Verdict }) {
  const sources = useStore((s) => s.sourcesById());
  const evidence = useStore((s) => s.evidence);
  const factors = [...verdict.decomposition].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const maxAbs = Math.max(...factors.map((f) => Math.abs(f.contribution)), 1);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Decomposition</h3>
        <span className="text-[10px] text-muted-foreground">model {verdict.modelVersion}</span>
      </div>
      <ul className="space-y-1.5">
        {factors.map((f) => {
          const ev = evidence.find((e) => e.id === f.evidenceId);
          const src = sources[f.sourceId];
          const sign = f.contribution >= 0 ? "+" : "−";
          const widthPct = (Math.abs(f.contribution) / maxAbs) * 100;
          return (
            <li key={f.evidenceId} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="mono shrink-0 text-muted-foreground">{f.claimType}</span>
                  <span className="truncate text-muted-foreground">{src?.name ?? f.sourceId}</span>
                  {ev?.isTransitive && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 text-[9px] uppercase tracking-wider text-amber-300">
                          transitive
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Bridged via {ev.bridgingEntityId}. Weighted at 0.4× to prevent false-attribution propagation (§3.3).
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <span className={f.contribution >= 0 ? "mono text-emerald-300" : "mono text-red-300"}>
                  {sign}{Math.abs(f.contribution).toFixed(1)}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted/50">
                  <div
                    className={f.contribution >= 0 ? "absolute h-full bg-emerald-400/70" : "absolute h-full bg-red-400/70"}
                    style={{ width: `${widthPct}%`, right: f.contribution >= 0 ? "auto" : 0 }}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  w {f.weight} · r {f.recencyMultiplier.toFixed(2)}
                </span>
              </div>
              <div className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">{f.explanation}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
