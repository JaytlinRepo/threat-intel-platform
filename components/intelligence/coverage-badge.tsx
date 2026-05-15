// CoverageBadge — one-glance health pill for IRs. Green = matched in the last
// 7 days, amber = matched but nothing in the last 7, red = nothing in 30 days
// or paused. Reads as a traffic light, not as a metric — the CTI lead sees
// red and knows where to look first.

import type { CoverageStatus } from "@/lib/ir-coverage";
import { CheckCircle2, CircleAlert, CircleSlash } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CoverageBadgeProps {
  status: CoverageStatus;
  /** Compact pill for list rows; full pill carries a short status word. */
  variant?: "compact" | "full";
}

interface BadgeShape {
  label: string;
  helper: string;
  cls: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SHAPE: Record<CoverageStatus, BadgeShape> = {
  healthy: {
    label: "Healthy",
    helper: "Matches in the last 7 days",
    cls: "border-emerald-300/40 bg-emerald-300/10 text-emerald-300",
    icon: CheckCircle2,
  },
  low: {
    label: "Low",
    helper: "Matches exist, but none in the last 7 days",
    cls: "border-amber-300/40 bg-amber-300/10 text-amber-300",
    icon: CircleAlert,
  },
  dark: {
    label: "Dark",
    helper: "No matches in 30 days (or requirement paused)",
    cls: "border-red-300/40 bg-red-300/10 text-red-300",
    icon: CircleSlash,
  },
};

export function CoverageBadge({ status, variant = "full" }: CoverageBadgeProps) {
  const shape = SHAPE[status];
  const Icon = shape.icon;
  return (
    <span
      title={shape.helper}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-widest",
        shape.cls
      )}
    >
      <Icon className="h-2.5 w-2.5" />
      {variant === "full" && shape.label}
    </span>
  );
}
