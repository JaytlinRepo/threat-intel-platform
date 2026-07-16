"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Gauge } from "lucide-react";
import { dashboardCardClass } from "@/components/dashboard";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { summarizeByType } from "@/lib/indicator-activity";
import type { ModelCalibration } from "@/lib/demo-metrics";
import { priorityTier } from "@/lib/live-dashboard";
import { DASHBOARD_EYEBROW } from "@/components/dashboard/dashboard-typography";
import { cn } from "@/lib/utils";
import type { computeIndicatorActivity } from "@/lib/indicator-activity";

export function LiveDashboardDeltaBadge({ value, suffix }: { value: number; suffix: string }) {
  if (value === 0) {
    return (
      <span className="text-foreground/70">
        unchanged <span className="text-foreground/78">{suffix}</span>
      </span>
    );
  }
  const up = value > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  const color = up ? "text-amber-300" : "text-emerald-300";
  return (
    <span className={cn("inline-flex items-center gap-1", color)}>
      <Icon className="h-3 w-3" />
      <span className="font-mono tabular-nums">{Math.abs(value)}</span>
      <span className="text-foreground/70"> {suffix}</span>
    </span>
  );
}

export function LiveDashboardPriorityChip({ priority }: { priority: "p0" | "p1" | "p2" }) {
  const cls =
    priority === "p0"
      ? "bg-primary text-primary-foreground border-transparent"
      : priority === "p1"
        ? "border-foreground/25 text-foreground bg-transparent"
        : "border-foreground/15 text-foreground/70 bg-transparent";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border px-1.5 py-0.5 text-[12px] uppercase tracking-widest font-medium",
        cls
      )}
    >
      {priority}
    </span>
  );
}

export function LiveDashboardIRCoverageLine({ coverage }: { coverage?: { matches: number } }) {
  const matches = coverage?.matches ?? 0;
  if (matches === 0) {
    return (
      <div className="mt-2 flex items-center gap-1.5 text-[12px]">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
        <span className="text-amber-300/85">No matches this week — coverage gap?</span>
      </div>
    );
  }
  return (
    <div className="mt-2 flex items-center gap-1.5 text-[12px] text-foreground/70">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
      <span>
        <span className="font-mono tabular-nums text-foreground/80">{matches}</span> match
        {matches === 1 ? "" : "es"} this week
      </span>
    </div>
  );
}

export function LiveDashboardCalibrationCard({ calibration }: { calibration: ModelCalibration }) {
  const pct = Math.round(calibration.blockRate * 100);
  const targetPct = Math.round(calibration.target * 100);
  const hitting = calibration.blockRate >= calibration.target;
  return (
    <div className={dashboardCardClass("lg")}>
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-foreground/78">
          Calibration · 30d
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="What does calibration mean?"
                className="inline-flex h-3 w-3 items-center justify-center text-foreground/72 hover:text-foreground/85 transition-colors"
              >
                <Gauge className="h-3 w-3" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left" className="max-w-[280px]">
              <div className="text-[13px] leading-relaxed text-foreground/85">
                Verdicts of {calibration.bucket} should correspond to a real attack ~{targetPct}% of
                the time. Computed from closed-loop disposition over the last 30 days. n=
                {calibration.sampleSize}.
              </div>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="font-mono text-[22px] leading-none font-semibold tabular-nums text-foreground">
          {pct}%
        </span>
        <span className="text-[13px] text-foreground/70">verdicts of {calibration.bucket} blocked</span>
      </div>
      <div className="relative mt-3 h-1.5 w-full overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
        <div
          className={cn("absolute h-full", hitting ? "bg-emerald-400" : "bg-amber-400")}
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute top-0 h-full w-px bg-primary/60"
          style={{ left: `${targetPct}%` }}
          aria-label={`target ${targetPct}%`}
        />
      </div>
      <div className="mt-1.5 text-[12px] text-foreground/70">
        target <span className="font-mono tabular-nums text-foreground/80">{targetPct}%</span> ·{" "}
        <span className="font-mono tabular-nums text-foreground/70">n={calibration.sampleSize}</span>
      </div>
    </div>
  );
}

import type { ScoreDispositionDisagreement } from "@/lib/score-disposition-calibration";
import { relativeTime } from "@/lib/utils";
import { MessageSquareWarning } from "lucide-react";

export function LiveDashboardDisagreementCard({
  disagreements,
  onOpenIndicator,
}: {
  disagreements: ScoreDispositionDisagreement[];
  onOpenIndicator: (indicatorId: string) => void;
}) {
  if (disagreements.length === 0) return null;

  const preview = disagreements.slice(0, 3);

  return (
    <div className={dashboardCardClass("lg")}>
      <div className="flex items-center gap-2">
        <div className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.14em] text-foreground/78">
          <MessageSquareWarning className="h-3.5 w-3.5 text-amber-300" />
          Score vs disposition · 30d
        </div>
        <TooltipInfo>
          Analyst outcomes that diverged from the model score at deploy time — review for
          calibration.
        </TooltipInfo>
      </div>
      <ul className="mt-3 space-y-2">
        {preview.map((row) => (
          <li key={`${row.indicatorId}-${row.recordedAt}`}>
            <button
              type="button"
              onClick={() => onOpenIndicator(row.indicatorId)}
              className="w-full rounded-md border border-amber-400/20 bg-amber-400/[0.04] px-3 py-2.5 text-left transition-colors hover:border-amber-400/35 hover:bg-amber-400/[0.07]"
            >
              <div className="font-mono text-[13px] text-foreground">{row.indicatorLabel}</div>
              <div className="mt-0.5 text-[12px] text-amber-200/85">{row.summary}</div>
              <div className="mt-1 text-[11px] text-foreground/55">{relativeTime(row.recordedAt)}</div>
            </button>
          </li>
        ))}
      </ul>
      {disagreements.length > preview.length && (
        <p className="mt-2 text-[12px] text-foreground/60">
          +{disagreements.length - preview.length} more in activity log
        </p>
      )}
    </div>
  );
}

const ACTIVITY_COLLAPSE_KEY = "tg:dashboards:activity-collapsed";

interface ActivityListRow {
  id: string;
  primary: string;
  secondary?: string;
  tone?: "default" | "amber";
}

function ActivityListCard({
  label,
  count,
  subline,
  emptyMessage,
  rows,
  defaultVisible = 3,
  onSelect,
}: {
  label: string;
  count: number;
  subline: string;
  emptyMessage: string;
  rows: ActivityListRow[];
  defaultVisible?: number;
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? rows : rows.slice(0, defaultVisible);
  const overflow = rows.length - defaultVisible;
  return (
    <div className={dashboardCardClass("md")}>
      <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/78">{label}</div>
      <div className="mt-2 flex items-baseline gap-3">
        <span className="font-mono text-[28px] font-semibold tabular-nums text-foreground">{count}</span>
        <span className="text-[13px] text-foreground/78">
          {count === 0 ? emptyMessage : subline}
        </span>
      </div>
      {rows.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-foreground/10 pt-3">
          {visible.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => onSelect(row.id)}
                className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-foreground/85 hover:bg-foreground/[0.04] hover:text-foreground"
              >
                <span className="font-mono truncate">{row.primary}</span>
                {row.secondary && (
                  <span
                    className={cn(
                      "shrink-0 text-[12px]",
                      row.tone === "amber" ? "text-amber-300/85" : "text-foreground/72"
                    )}
                  >
                    {row.secondary}
                  </span>
                )}
              </button>
            </li>
          ))}
          {overflow > 0 && (
            <li>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="mt-1 inline-flex items-center gap-1 text-[12px] text-foreground/78 hover:text-foreground"
              >
                {expanded ? (
                  <>
                    <ChevronDown className="h-3 w-3 rotate-180" /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" /> Show all {rows.length}
                  </>
                )}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function activityTypeBreakdownSubline(items: { type: string }[]): string {
  if (items.length === 0) return "";
  const counts = summarizeByType(items as never);
  const parts = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type, n]) => `${n} ${type.replace(/_/g, " ")}${n === 1 ? "" : "s"}`);
  return parts.join(", ");
}

export function LiveDashboardActivitySection({
  activity,
}: {
  activity: ReturnType<typeof computeIndicatorActivity>;
}) {
  const [collapsed, setCollapsed] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const { openIndicator } = useEntityOverlay();
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(ACTIVITY_COLLAPSE_KEY);
    if (saved === "1") setCollapsed(true);
    else if (saved === "0") setCollapsed(false);
    else setCollapsed(true);
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    if (typeof window === "undefined") return;
    window.localStorage.setItem(ACTIVITY_COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed, loaded]);

  const totalSurfaced =
    activity.newToday.length + activity.reEmerged.length + activity.deprecatedSignal.length;

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-[1rem_1fr] items-start gap-3">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="mt-1 inline-flex text-foreground/78 hover:text-foreground"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand activity" : "Collapse activity"}
        >
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 transition-transform",
              collapsed && "-rotate-90"
            )}
          />
        </button>
        <div className="min-w-0 space-y-1">
          <div className={DASHBOARD_EYEBROW}>Indicator activity · last 24h</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              className="text-left text-[20px] font-medium tracking-tight text-foreground hover:text-foreground"
              aria-expanded={!collapsed}
            >
              What&apos;s showing up right now
              {collapsed && totalSurfaced > 0 && (
                <span className="ml-2 font-mono text-[14px] font-normal tabular-nums text-foreground/78">
                  · {totalSurfaced} surfaced
                </span>
              )}
            </button>
            <TooltipInfo>
              New arrivals, dormant indicators waking up, and deprecated records that just generated
              signal again. Re-emergence is the most surprising signal in the inventory — quiet
              things returning to life.
            </TooltipInfo>
          </div>
        </div>
      </div>

      {!collapsed && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <ActivityListCard
            label="New today"
            count={activity.newToday.length}
            subline={activityTypeBreakdownSubline(activity.newToday)}
            emptyMessage="No new indicators in the last 24 hours."
            rows={activity.newToday.map((i) => ({
              id: i.id,
              primary: i.value,
              secondary: `${i.type}`,
            }))}
            onSelect={openIndicator}
          />
          <ActivityListCard
            label="Re-emerged from dormant"
            count={activity.reEmerged.length}
            subline="quiet ≥30d, observed in last 24h"
            emptyMessage="Nothing waking up right now."
            rows={activity.reEmerged.map((r) => ({
              id: r.indicator.id,
              primary: r.indicator.value,
              secondary: `quiet ${r.dormancyDays}d`,
            }))}
            onSelect={openIndicator}
          />
          <ActivityListCard
            label="Deprecated, signal again"
            count={activity.deprecatedSignal.length}
            subline="deprecated, observed in last 7d"
            emptyMessage="No deprecated records lighting up."
            rows={activity.deprecatedSignal.map((s) => ({
              id: s.indicator.id,
              primary: s.indicator.value,
              secondary: "back",
              tone: "amber" as const,
            }))}
            onSelect={openIndicator}
          />
        </div>
      )}
    </section>
  );
}

export { priorityTier as liveDashboardPriorityTier };
