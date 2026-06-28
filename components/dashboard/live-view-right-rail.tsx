"use client";

import Link from "next/link";
import { FileSearch } from "lucide-react";
import { dashboardCardClass } from "@/components/dashboard";
import {
  LiveDashboardCalibrationCard,
  LiveDashboardDisagreementCard,
  LiveDashboardIRCoverageLine,
  LiveDashboardPriorityChip,
  liveDashboardPriorityTier,
} from "@/components/dashboard/live-dashboard-widgets";
import type { IntelligenceRequirement } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { ScoreDispositionDisagreement } from "@/lib/score-disposition-calibration";

export function LiveViewRightRail({
  irs,
  irCoverage,
  sourceReliabilityChanges,
  modelCalibration,
  scoreDisagreements,
  onOpenIndicator,
}: {
  irs: IntelligenceRequirement[];
  irCoverage: Record<string, { matches: number }>;
  sourceReliabilityChanges: number;
  modelCalibration: ReturnType<typeof import("@/lib/demo-metrics").computeModelCalibrationFromEvents>;
  scoreDisagreements: ScoreDispositionDisagreement[];
  onOpenIndicator: (id: string) => void;
}) {
  return (
    <aside className="space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
      <div className={dashboardCardClass("lg")}>
        <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">
          Active intelligence requirements
        </div>
        <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
          What you&apos;re looking for
        </h3>
        <div className="mt-4 space-y-2">
          {irs.filter((i) => i.active).map((ir) => {
            const tier = liveDashboardPriorityTier(ir.priority);
            const coverage = irCoverage[ir.id];
            return (
              <Link
                key={ir.id}
                href="/intelligence/requirements"
                className={cn("block rounded-md border p-3 transition-colors", tier.cardClass)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("text-[14px]", tier.titleClass)}>{ir.pir}</span>
                  <LiveDashboardPriorityChip priority={ir.priority} />
                </div>
                <p className={cn("mt-1 text-[13px] leading-relaxed line-clamp-2", tier.bodyClass)}>
                  {ir.description}
                </p>
                <LiveDashboardIRCoverageLine coverage={coverage} />
              </Link>
            );
          })}
        </div>
      </div>

      <Link
        href="/intelligence/sources"
        className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[14px] transition-colors hover:border-white/20 hover:bg-white/[0.04]"
      >
        <span className="inline-flex items-center gap-2 text-[#D6D8D8]/70">
          <FileSearch className="h-3.5 w-3.5 text-[hsl(var(--brand-cyan))]" />
          <span>
            <span className="font-mono tabular-nums text-[#D6D8D8]">{sourceReliabilityChanges}</span>{" "}
            sources changed reliability this week
          </span>
        </span>
        <span className="text-[#D6D8D8]/78">→</span>
      </Link>

      <LiveDashboardCalibrationCard calibration={modelCalibration} />
      <LiveDashboardDisagreementCard
        disagreements={scoreDisagreements}
        onOpenIndicator={onOpenIndicator}
      />
    </aside>
  );
}
