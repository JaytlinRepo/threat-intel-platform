"use client";

// Top-scored indicators panel — the headline indicators that arrived in the
// active window, sorted by verdict score descending. Used on Patterns + Trends
// to give the analyst a specific list (the tiles say "how many"; this says
// "which ones in particular").
//
// Each row is a button that opens the IndicatorQuickLook modal in the parent
// view — same pattern the Live tab uses for activity rows.

import { dashboardCardClass } from "@/components/dashboard/dashboard-card";
import type { ScoredIndicator } from "@/lib/week-overview";
import { verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { relativeTime } from "@/lib/utils";
import { TrendingUp } from "lucide-react";

export interface TopScoredIndicatorsProps {
  /** Sorted score-descending. Renderer doesn't re-sort. */
  rows: ScoredIndicator[];
  /** Click handler — parent opens its quick-look modal with this id. */
  onSelect: (id: string) => void;
  /** Window length, for the empty-state copy ("No indicators in 7 days"). */
  windowDays: number;
}

export function TopScoredIndicators({ rows, onSelect, windowDays }: TopScoredIndicatorsProps) {
  return (
    <div
      className={dashboardCardClass(
        "none",
        "flex max-h-[min(32rem,calc(100vh-18rem))] flex-col"
      )}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3">
        <div className="flex min-w-0 items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <TrendingUp className="h-3 w-3" />
          Highest-scoring indicators · last {windowDays} days
        </div>
        <span className="text-[12px] text-[#D6D8D8]/72">Sorted by verdict score</span>
      </div>
      {rows.length === 0 ? (
        <div className="p-6 text-[14px] text-[#D6D8D8]/78">
          No indicators arrived in the last {windowDays} days.
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto">
          {rows.map(({ indicator, verdict }) => (
            <li key={indicator.id}>
              <button
                type="button"
                onClick={() => onSelect(indicator.id)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 text-left hover:bg-white/[0.03]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[14px] text-[#D6D8D8] truncate">
                      {indicator.value}
                    </span>
                    <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                      {indicator.type}
                    </Badge>
                    {indicator.internalObservation && (
                      <Badge
                        variant="outline"
                        className="border-[#D6D8D8] bg-[#D6D8D8] text-[#0B1018] text-[11px] uppercase tracking-widest"
                      >
                        Internal
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 text-[13px] text-[#D6D8D8]/78 capitalize">
                    {indicator.activityClass.replace(/_/g, " ")} ·{" "}
                    {relativeTime(indicator.createdAt)}
                  </div>
                </div>
                <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
