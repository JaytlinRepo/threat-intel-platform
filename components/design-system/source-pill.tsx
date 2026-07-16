// SourcePill — design-system primitive.
//
// Replaces the plain `<Badge variant="outline">{source.name}</Badge>` pattern.
// Carries source name, category icon, and reliability as one element so the
// reader sees "how much this source counts" without leaving the row.
//
// Color treatment (ui-vocabulary.md §source pill):
//   - Internal sources (your-own-data) — primary cyan-blue tint
//   - High-reliability (> 0.8) — neutral
//   - Mid (0.5..0.8) — slightly muted
//   - Low (< 0.5) — visibly de-emphasized
//
// Variants:
//   - compact            name + icon only; reliability on hover/tooltip parent
//   - with-reliability   name + icon + reliability number (default)
//   - expanded           name + icon + reliability bar inline (for sources list)
//
// Knows nothing about evidence — takes source-shaped data and renders.

import { cn } from "@/lib/utils";
import { Building2, Database, FileSearch, Users, UserRound, Wrench } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type SourceCategoryKind =
  | "feed"
  | "internal"
  | "open_source"
  | "partner"
  | "human"
  | "vendor";

export type SourcePillVariant = "compact" | "with-reliability" | "expanded";

interface SourcePillProps {
  name: string;
  category: SourceCategoryKind;
  reliability: number; // 0..1
  variant?: SourcePillVariant;
  /** When true, the pill is rendered with the internal-source primary tint regardless of category. */
  isInternal?: boolean;
  className?: string;
  title?: string; // browser-tooltip; consumers can wrap with their own tooltip
}

const CATEGORY_ICON: Record<SourceCategoryKind, LucideIcon> = {
  feed: Database,
  internal: Building2,
  open_source: FileSearch,
  partner: Users,
  human: UserRound,
  vendor: Wrench,
};

const CATEGORY_LABEL: Record<SourceCategoryKind, string> = {
  feed: "Feed",
  internal: "Internal",
  open_source: "Open source",
  partner: "Partner",
  human: "Human",
  vendor: "Vendor",
};

// Returns the visual tier the pill should render in.
function tier(reliability: number, isInternal?: boolean): "internal" | "high" | "mid" | "low" {
  if (isInternal) return "internal";
  if (reliability >= 0.8) return "high";
  if (reliability >= 0.5) return "mid";
  return "low";
}

const TIER_BORDER: Record<ReturnType<typeof tier>, string> = {
  internal: "border-[hsl(var(--primary))]/40 bg-[hsl(var(--primary))]/5",
  high: "border-foreground/15 bg-card",
  mid: "border-foreground/10 bg-card",
  low: "border-foreground/10 bg-foreground/[0.03]",
};

const TIER_TEXT: Record<ReturnType<typeof tier>, string> = {
  internal: "text-[hsl(var(--primary))]",
  high: "text-foreground",
  mid: "text-foreground/80",
  low: "text-foreground/70",
};

const TIER_ICON: Record<ReturnType<typeof tier>, string> = {
  internal: "text-[hsl(var(--primary))]",
  high: "text-foreground/80",
  mid: "text-foreground/70",
  low: "text-foreground/65",
};

export function SourcePill({
  name,
  category,
  reliability,
  variant = "with-reliability",
  isInternal,
  className,
  title,
}: SourcePillProps) {
  const Icon = CATEGORY_ICON[category];
  const t = tier(reliability, isInternal ?? category === "internal");
  const pct = Math.round(reliability * 100);
  const truncated = name.length > 20 ? `${name.slice(0, 19)}…` : name;

  const tooltipText =
    title ??
    `${name} · ${CATEGORY_LABEL[category]} · reliability ${pct}%${isInternal || category === "internal" ? " · internal" : ""}`;

  if (variant === "compact") {
    return (
      <span
        title={tooltipText}
        className={cn(
          "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[13px]",
          TIER_BORDER[t],
          TIER_TEXT[t],
          className
        )}
      >
        <Icon className={cn("h-3 w-3", TIER_ICON[t])} aria-hidden />
        <span className="truncate max-w-[140px]">{truncated}</span>
      </span>
    );
  }

  if (variant === "with-reliability") {
    return (
      <span
        title={tooltipText}
        className={cn(
          "inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[13px]",
          TIER_BORDER[t],
          TIER_TEXT[t],
          className
        )}
      >
        <Icon className={cn("h-3 w-3", TIER_ICON[t])} aria-hidden />
        <span className="truncate max-w-[160px]">{truncated}</span>
        <span className="mx-1 h-3 w-px bg-current opacity-20" aria-hidden />
        <span className="font-mono tabular-nums text-[12px] opacity-80">{pct}%</span>
      </span>
    );
  }

  // expanded — full row with reliability bar
  return (
    <span
      title={tooltipText}
      className={cn(
        "inline-flex w-full items-center gap-3 rounded-md border px-3 py-2",
        TIER_BORDER[t],
        className
      )}
    >
      <Icon className={cn("h-4 w-4 shrink-0", TIER_ICON[t])} aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className={cn("truncate text-[15px] font-medium", TIER_TEXT[t])}>{name}</span>
          <span className="font-mono tabular-nums text-[13px] text-foreground/70">{pct}%</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            {CATEGORY_LABEL[category]}
          </span>
          <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
            <div
              className={cn("h-full rounded-full", reliabilityFill(t))}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>
    </span>
  );
}

function reliabilityFill(t: ReturnType<typeof tier>): string {
  switch (t) {
    case "internal":
      return "bg-[hsl(var(--primary))]";
    case "high":
      return "bg-primary";
    case "mid":
      return "bg-primary/55";
    case "low":
      return "bg-primary/30";
  }
}
