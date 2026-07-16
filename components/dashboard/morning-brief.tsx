"use client";

import { EntityLink } from "@/components/shell/entity-overlay";
import type { MorningBriefPriority } from "@/lib/morning-brief";
import type { RecommendationAction } from "@/lib/indicator-recommendation";
import { cn } from "@/lib/utils";

const ACTION_META: Record<RecommendationAction, { label: string; tone: string }> = {
  block: { label: "Block", tone: "text-red-600 dark:text-red-300" },
  monitor: { label: "Monitor", tone: "text-amber-600 dark:text-amber-300" },
  allow: { label: "Allow", tone: "text-emerald-600 dark:text-emerald-300" },
};

function PriorityRow({ priority }: { priority: MorningBriefPriority }) {
  const meta = ACTION_META[priority.recommendation.action];
  // One quiet context line: where it points, not a wall of reasons. The actor is
  // already in the headline, so keep this to any critical-asset exposure.
  const context = [
    priority.orgContext.matchedAssets.length > 0 ? priority.orgContext.exposureSummary : null,
  ].filter(Boolean);

  return (
    <li>
      <EntityLink
        kind="indicator"
        id={priority.indicator.id}
        className="group -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-3 transition-colors hover:bg-foreground/[0.03]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] tabular-nums text-foreground/40">#{priority.rank}</span>
            <span className="text-[15px] font-medium text-foreground">{priority.headline}</span>
          </div>
          <div className="mt-0.5 truncate text-[13px] text-foreground/55">
            <span className="font-mono">{priority.indicator.value}</span>
            {context.length > 0 && ` · ${context.join(" · ")}`}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className={cn("text-[13px] font-medium", meta.tone)}>{meta.label}</div>
          <div className="mt-0.5 font-mono text-[12px] tabular-nums text-foreground/45">
            {priority.recommendation.confidencePct}%
          </div>
        </div>
      </EntityLink>
    </li>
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
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[20px] font-medium tracking-tight text-foreground">
          What to focus on now
        </h2>
        {newSinceLastLook != null && newSinceLastLook > 0 && (
          <span className="text-[13px] text-foreground/55">
            <span className="font-mono tabular-nums text-foreground/80">{newSinceLastLook}</span> new
            since your last visit
          </span>
        )}
      </div>

      {priorities.length === 0 ? (
        <p className="text-[14px] text-foreground/60">
          Nothing needs watching above your relevance floor.
        </p>
      ) : (
        <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
          {priorities.map((priority) => (
            <PriorityRow key={priority.indicator.id} priority={priority} />
          ))}
        </ul>
      )}
    </section>
  );
}
