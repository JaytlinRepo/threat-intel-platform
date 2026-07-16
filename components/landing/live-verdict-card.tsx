// Landing verdict preview — renders the featured indicator's real verdict using
// the same design-system primitives the workbench uses (ScoreChip, SourcePill,
// SourceAgreementBar). Data comes from lib/landing-preview via the server page,
// so the numbers are the live scoring engine's output, not marketing mockups.

import { Database, Eye } from "lucide-react";
import { ScoreChip, SourcePill } from "@/components/design-system";
import { SourceAgreementBar } from "@/components/verdict/source-agreement-bar";
import { claimTypeLabel } from "@/lib/verdict-display";
import type { LandingVerdictPreview } from "@/lib/landing-preview";

export function LiveVerdictCard({ verdict }: { verdict: LandingVerdictPreview }) {
  const maxAbs = Math.max(
    ...verdict.decomposition.map((row) => Math.abs(row.contribution)),
    1
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[15px] text-foreground">{verdict.indicatorValue}</span>
        <span className="rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          {verdict.indicatorType}
        </span>
        <span className="rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          {verdict.sensitivity}
        </span>
        {verdict.internalObservationCount > 0 && (
          <span className="rounded border border-[hsl(var(--primary))]/40 bg-[hsl(var(--primary))]/10 px-1.5 py-0.5 text-[12px] uppercase tracking-[0.14em] text-[hsl(var(--primary))]">
            Internal · {verdict.internalObservationCount}
          </span>
        )}
        <span className="ml-auto font-mono text-[12px] text-foreground/65">
          model {verdict.modelVersion}
        </span>
      </div>

      <ScoreChip
        score={verdict.score}
        uncertaintyLow={verdict.uncertaintyLow}
        uncertaintyHigh={verdict.uncertaintyHigh}
        completeness={verdict.completeness}
        confidence={verdict.confidence}
        variant="full"
      />

      <SourceAgreementBar agreement={verdict.agreement} />

      <div className="space-y-2.5">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
          Decomposition
        </div>
        {verdict.decomposition.map((row, index) => {
          const positive = row.contribution >= 0;
          const widthPct = (Math.abs(row.contribution) / maxAbs) * 100;
          return (
            <div key={`${row.claimType}-${index}`} className="text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="shrink-0 font-mono text-[12px] uppercase tracking-[0.12em] text-foreground/70"
                    title={claimTypeLabel(row.claimType)}
                  >
                    {row.claimType}
                  </span>
                  <SourcePill
                    name={row.sourceName}
                    category={row.sourceCategory}
                    reliability={row.sourceReliability}
                    isInternal={row.isInternal}
                    variant="compact"
                  />
                  {row.isTransitive && (
                    <span className="rounded border border-amber-400/30 bg-amber-400/10 px-1 text-[11px] uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      transitive
                    </span>
                  )}
                </div>
                <span
                  className={
                    positive
                      ? "font-mono tabular-nums text-emerald-300"
                      : "font-mono tabular-nums text-red-700 dark:text-red-300"
                  }
                >
                  {positive ? "+" : "−"}
                  {Math.abs(row.contribution).toFixed(1)}
                </span>
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
                <div
                  className={positive ? "h-full bg-emerald-400" : "h-full bg-red-400"}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-foreground/10 pt-3 text-[12px] text-foreground/70">
        <span className="inline-flex items-center gap-1.5">
          <Database className="h-3 w-3" /> {verdict.sourceCount} sources
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3 w-3" /> {verdict.evidenceCount} evidence
        </span>
      </div>
    </div>
  );
}
