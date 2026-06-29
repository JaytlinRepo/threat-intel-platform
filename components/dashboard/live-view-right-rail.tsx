"use client";

import Link from "next/link";
import { dashboardCardClass } from "@/components/dashboard";
import { DashboardCollapsibleSection } from "@/components/dashboard/dashboard-collapsible-section";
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
  modelCalibration,
  scoreDisagreements,
  onOpenIndicator,
}: {
  irs: IntelligenceRequirement[];
  irCoverage: Record<string, { matches: number }>;
  modelCalibration: ReturnType<typeof import("@/lib/demo-metrics").computeModelCalibrationFromEvents>;
  scoreDisagreements: ScoreDispositionDisagreement[];
  onOpenIndicator: (id: string) => void;
}) {
  const activeIrs = irs.filter((i) => i.active);
  const hasModelHealth = scoreDisagreements.length > 0;

  return (
    <aside className="space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
      <div className={dashboardCardClass("lg")}>
        <div className="text-[12px] uppercase tracking-[0.14em] text-[#D6D8D8]/78">
          Intelligence requirements
        </div>
        <h3 className="mt-1 text-[16px] font-medium tracking-tight text-[#D6D8D8]">
          What you&apos;re tracking
        </h3>
        <div className="mt-4 space-y-2">
          {activeIrs.map((ir) => {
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

      <DashboardCollapsibleSection
        title="Model health"
        subtitle="Calibration and score-vs-disposition drift over the last 30 days."
        defaultCollapsed={!hasModelHealth}
      >
        <div className="space-y-3">
          <LiveDashboardCalibrationCard calibration={modelCalibration} />
          <LiveDashboardDisagreementCard
            disagreements={scoreDisagreements}
            onOpenIndicator={onOpenIndicator}
          />
        </div>
      </DashboardCollapsibleSection>
    </aside>
  );
}
