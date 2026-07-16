"use client";

import { DashboardCollapsibleSection } from "@/components/dashboard/dashboard-collapsible-section";
import {
  LiveDashboardCalibrationCard,
  LiveDashboardDisagreementCard,
} from "@/components/dashboard/live-dashboard-widgets";
import type { ScoreDispositionDisagreement } from "@/lib/score-disposition-calibration";

export function LiveViewRightRail({
  modelCalibration,
  scoreDisagreements,
  onOpenIndicator,
}: {
  modelCalibration: ReturnType<typeof import("@/lib/demo-metrics").computeModelCalibrationFromEvents>;
  scoreDisagreements: ScoreDispositionDisagreement[];
  onOpenIndicator: (id: string) => void;
}) {
  const hasModelHealth = scoreDisagreements.length > 0;

  return (
    <aside className="space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:pr-1">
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
