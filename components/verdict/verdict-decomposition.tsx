"use client";
import { useStore, useSourcesMap } from "@/lib/store";
import type { Verdict } from "@/lib/types";
import { SourcePill } from "@/components/design-system";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function VerdictDecomposition({ verdict }: { verdict: Verdict }) {
  const sources = useSourcesMap();
  const evidence = useStore((s) => s.evidence);
  const factors = [...verdict.decomposition].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const maxAbs = Math.max(...factors.map((f) => Math.abs(f.contribution)), 1);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-[13px] font-semibold text-[#D6D8D8]">Decomposition</h3>
        <span className="font-mono text-[10px] text-[#D6D8D8]/55">model {verdict.modelVersion}</span>
      </div>
      <ul className="space-y-2">
        {factors.map((f) => {
          const ev = evidence.find((e) => e.id === f.evidenceId);
          const src = sources[f.sourceId];
          const sign = f.contribution >= 0 ? "+" : "−";
          const widthPct = (Math.abs(f.contribution) / maxAbs) * 100;
          return (
            <li key={f.evidenceId} className="text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 font-mono text-[10px] uppercase tracking-[0.12em] text-[#D6D8D8]/55">
                    {f.claimType}
                  </span>
                  {src && (
                    <SourcePill
                      name={src.name}
                      category={src.category}
                      reliability={src.reliability}
                      isInternal={src.category === "internal"}
                      variant="compact"
                    />
                  )}
                  {ev?.isTransitive && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="rounded border border-amber-200 bg-amber-50 px-1 text-[9px] uppercase tracking-wider text-amber-700">
                          transitive
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        Bridged via {ev.bridgingEntityId}. Weighted at 0.4× to prevent false-attribution propagation (§3.3).
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
                <span
                  className={
                    f.contribution >= 0
                      ? "font-mono tabular-nums text-[12px] text-emerald-700"
                      : "font-mono tabular-nums text-[12px] text-red-700"
                  }
                >
                  {sign}
                  {Math.abs(f.contribution).toFixed(1)}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={
                      f.contribution >= 0
                        ? "absolute h-full bg-emerald-500"
                        : "absolute h-full bg-red-500"
                    }
                    style={{ width: `${widthPct}%`, right: f.contribution >= 0 ? "auto" : 0 }}
                  />
                </div>
                <span className="font-mono tabular-nums text-[10px] text-[#D6D8D8]/55">
                  w {f.weight} · r {f.recencyMultiplier.toFixed(2)}
                </span>
              </div>
              <div className="mt-1 line-clamp-1 text-[11px] text-[#D6D8D8]/55">{f.explanation}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
