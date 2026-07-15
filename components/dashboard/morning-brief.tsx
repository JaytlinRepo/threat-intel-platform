"use client";

import { Ban, Eye, ShieldCheck } from "lucide-react";
import { EntityLink } from "@/components/shell/entity-overlay";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import type { MorningBriefPriority } from "@/lib/morning-brief";
import type { RecommendationAction } from "@/lib/indicator-recommendation";
import { cn } from "@/lib/utils";
import { dashboardCardClass } from "@/components/dashboard/dashboard-card";

const ACTION_META: Record<
  RecommendationAction,
  { icon: typeof Ban; label: string; border: string; bg: string; tone: string }
> = {
  block: {
    icon: Ban,
    label: "Block",
    border: "border-red-400/25",
    bg: "bg-red-500/[0.05]",
    tone: "text-red-200",
  },
  monitor: {
    icon: Eye,
    label: "Monitor",
    border: "border-amber-400/25",
    bg: "bg-amber-500/[0.05]",
    tone: "text-amber-200",
  },
  allow: {
    icon: ShieldCheck,
    label: "Allow",
    border: "border-emerald-400/20",
    bg: "bg-emerald-500/[0.04]",
    tone: "text-emerald-200",
  },
};

function PriorityCard({ priority }: { priority: MorningBriefPriority }) {
  const meta = ACTION_META[priority.recommendation.action];
  const Icon = meta.icon;
  const reasons = priority.recommendation.reasons.slice(0, 3);

  return (
    <article
      className={cn(
        "flex min-w-0 flex-col",
        dashboardCardClass("md"),
        meta.border
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="text-[12px] font-medium uppercase tracking-[0.14em] text-foreground/75">
            Priority {priority.rank}
          </div>
          <h3 className="text-[15px] font-medium leading-snug text-foreground">
            {priority.headline}
          </h3>
          <EntityLink
            kind="indicator"
            id={priority.indicator.id}
            className="block truncate font-mono text-[13px] text-foreground/70 hover:text-foreground hover:underline underline-offset-2"
          >
            {priority.indicator.value}
          </EntityLink>
        </div>
        <div className="shrink-0 text-right">
          <div className="font-mono text-[22px] tabular-nums leading-none text-foreground">
            {priority.recommendation.confidencePct}%
          </div>
          <div className="mt-1 text-[12px] uppercase tracking-[0.12em] text-foreground/72">
            confidence
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-1.5 text-[13px] font-medium">
        <Icon className={cn("h-3.5 w-3.5", meta.tone)} />
        <span className={meta.tone}>
          Recommended: {priority.recommendation.actionLabel}
        </span>
      </div>

      {priority.threatActorSummary && (
        <p className="mt-2 text-[13px] text-violet-200/80">
          {priority.threatActorSummary}
        </p>
      )}

      {priority.orgContext.matchedAssets.length > 0 && (
        <p className="mt-2 text-[13px] text-foreground/78">
          {priority.orgContext.exposureSummary}
        </p>
      )}

      {priority.irMatches.length > 0 && (
        <p className="mt-2 text-[13px] text-foreground/78">
          Matches {priority.irMatches.length} intelligence requirement
          {priority.irMatches.length === 1 ? "" : "s"} — {priority.irMatches[0]?.pir}
        </p>
      )}

      <ul className="mt-3 flex-1 space-y-1.5">
        {reasons.map((reason) => (
          <li
            key={reason.id}
            className="flex items-start gap-2 text-[13px] leading-relaxed text-foreground/75"
          >
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
            <span>{reason.text}</span>
          </li>
        ))}
      </ul>

      <EntityLink
        kind="indicator"
        id={priority.indicator.id}
        className="mt-4 inline-flex text-[13px] font-medium text-foreground/80 hover:text-foreground hover:underline underline-offset-2"
      >
        Open evidence trail →
      </EntityLink>
    </article>
  );
}

export function MorningBrief({
  priorities,
  newSinceLastLook,
}: {
  priorities: MorningBriefPriority[];
  newSinceLastLook?: number | null;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            Morning brief
          </div>
          <div className="mt-1 flex items-center gap-2">
            <h2 className="text-[22px] font-medium tracking-tight text-foreground">
              What to focus on now
            </h2>
            <TooltipInfo>
              Mission-ranked priorities to keep watching, with the evidence behind them — separate
              from the act-now alerts above.
            </TooltipInfo>
          </div>
        </div>
        {newSinceLastLook != null && newSinceLastLook > 0 && (
          <div className="rounded-md border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1.5 text-[13px] text-foreground/80">
            <span className="font-mono tabular-nums text-foreground">{newSinceLastLook}</span> new
            since your last visit
          </div>
        )}
      </div>

      {priorities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 px-6 py-10 text-center">
          <p className="text-[15px] font-medium text-foreground">Queue is clear above the relevance floor</p>
          <p className="mt-1 text-[14px] text-foreground/70">
            No indicators currently warrant immediate action. Expand suppressed items if you need the
            long tail.
          </p>
        </div>
      ) : (
        <div
          className={cn(
            "grid gap-3",
            priorities.length === 1
              ? "grid-cols-1"
              : priorities.length === 2
                ? "grid-cols-1 md:grid-cols-2"
                : "grid-cols-1 lg:grid-cols-3"
          )}
        >
          {priorities.map((priority) => (
            <PriorityCard key={priority.indicator.id} priority={priority} />
          ))}
        </div>
      )}
    </section>
  );
}
