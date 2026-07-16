"use client";

import { Clock, MessageSquareWarning, ShieldCheck, Target, Timer, Zap } from "lucide-react";
import type { OutcomeMetrics } from "@/lib/outcome-metrics";
import { cn } from "@/lib/utils";
import { dashboardCardClass } from "@/components/dashboard/dashboard-card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipInfo } from "@/components/ui/tooltip-info";

function MetricCard({
  label,
  value,
  sublabel,
  delta,
  deltaGoodWhenLower,
  tooltip,
  icon: Icon,
  tone = "internal",
}: {
  label: string;
  value: string;
  sublabel?: string;
  delta?: number | null;
  deltaGoodWhenLower?: boolean;
  tooltip: string;
  icon: typeof Target;
  tone?: "internal" | "high" | "muted";
}) {
  const deltaLabel =
    delta != null && delta !== 0
      ? `${delta > 0 ? "+" : ""}${delta} vs prior period`
      : null;
  const deltaPositive = delta != null && delta > 0;
  const deltaIsGood = deltaGoodWhenLower ? !deltaPositive : deltaPositive;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <article className={dashboardCardClass("md", "relative")}>
          <div
            className={cn(
              "absolute inset-y-0 left-0 w-1",
              tone === "high" && "bg-[hsl(var(--sev-high))]",
              tone === "internal" && "bg-[hsl(var(--brand-cyan))]",
              tone === "muted" && "bg-foreground/15"
            )}
          />
          <div className="flex items-start justify-between gap-3 pl-2">
            <div className="min-w-0">
              <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/75">
                {label}
              </div>
              <div className="mt-1 font-mono text-[28px] tabular-nums leading-none text-foreground">
                {value}
              </div>
              {sublabel && (
                <p className="mt-1 text-[13px] text-foreground/78">{sublabel}</p>
              )}
              {deltaLabel && (
                <p
                  className={cn(
                    "mt-1 text-[12px]",
                    deltaIsGood ? "text-emerald-300/85" : "text-amber-900 dark:text-amber-200/85"
                  )}
                >
                  {deltaLabel}
                </p>
              )}
            </div>
            <Icon className="h-4 w-4 shrink-0 text-foreground/65" />
          </div>
        </article>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[280px] text-[13px] leading-relaxed">
        {tooltip}
      </TooltipContent>
    </Tooltip>
  );
}

export function OutcomeMetricsPanel({
  metrics,
  showHeader = true,
}: {
  metrics: OutcomeMetrics;
  showHeader?: boolean;
}) {
  const mttd =
    metrics.meanTimeToDecisionHours != null
      ? `${metrics.meanTimeToDecisionHours.toFixed(1)}h`
      : "—";

  return (
    <section className={showHeader ? "space-y-4" : undefined}>
      {showHeader && (
        <div className="flex items-center gap-2">
          <h2 className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Decision outcomes · last {metrics.windowDays} days
          </h2>
          <TooltipInfo>
            What the platform delivered — risks caught, noise suppressed, and analyst time saved.
          </TooltipInfo>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Risks caught pre-exploit"
          value={String(metrics.risksCaughtPreExploit)}
          delta={metrics.risksCaughtDelta}
          tooltip="High-confidence indicators blocked in your controls before bypass feedback arrived."
          icon={Target}
          tone="high"
        />
        <MetricCard
          label="Analyst hours saved"
          value={`${metrics.analystHoursSaved}h`}
          sublabel="Estimated from triage automation"
          tooltip="Heuristic: 8 min per mass-scanner suppressed, 15 min per high-confidence block decision, 20 min per structured recommendation challenge."
          icon={Zap}
          tone="internal"
        />
        <MetricCard
          label="Mean time to decision"
          value={mttd}
          delta={metrics.meanTimeDeltaHours}
          deltaGoodWhenLower
          sublabel="Indicator → disposition"
          tooltip="Median hours from indicator landing to first disposition outcome in the window."
          icon={Timer}
          tone="internal"
        />
        <MetricCard
          label="False positives caught"
          value={String(metrics.falsePositivesCaught)}
          delta={metrics.falsePositivesDelta}
          deltaGoodWhenLower
          tooltip="Controls returned false-positive feedback — closed-loop signal for source reliability."
          icon={ShieldCheck}
          tone="muted"
        />
        <MetricCard
          label="Noise suppressed"
          value={String(metrics.noiseSuppressed)}
          sublabel="Mass scanners not enforced"
          tooltip="Confirmed mass scanners kept out of enforcement recommendations unless internally observed."
          icon={Clock}
          tone="muted"
        />
        <MetricCard
          label="Recommendations challenged"
          value={String(metrics.recommendationChallenges)}
          sublabel={
            metrics.blockEffectivenessPct != null
              ? `${metrics.blockEffectivenessPct}% block effectiveness`
              : undefined
          }
          tooltip="Analyst challenges logged with evidence trail — feeds model and source calibration."
          icon={MessageSquareWarning}
          tone="internal"
        />
      </div>
    </section>
  );
}
