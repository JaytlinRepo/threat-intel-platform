// CoverageBadge — one-glance coverage state for IRs. Colored text only
// (no pill chrome): green = matched in the last 7 days, amber = matched but
// nothing in the last 7, red = nothing in 30 days or paused.

import type { CoverageStatus } from "@/lib/ir-coverage";
import { cn } from "@/lib/utils";

export interface CoverageBadgeProps {
  status: CoverageStatus;
  /** Compact shows status via color + title only; full includes the status word. */
  variant?: "compact" | "full";
}

const SHAPE: Record<CoverageStatus, { label: string; helper: string; tone: string }> = {
  healthy: {
    label: "Healthy",
    helper: "Matches in the last 7 days",
    tone: "text-emerald-300",
  },
  low: {
    label: "Low",
    helper: "Matches exist, but none in the last 7 days",
    tone: "text-amber-300",
  },
  dark: {
    label: "Dark",
    helper: "No matches in 30 days (or requirement paused)",
    tone: "text-red-300",
  },
};

export function CoverageBadge({ status, variant = "full" }: CoverageBadgeProps) {
  const shape = SHAPE[status];
  return (
    <span
      title={shape.helper}
      className={cn(
        "text-[11px] font-medium uppercase tracking-widest",
        shape.tone,
        variant === "compact" && "sr-only"
      )}
    >
      {shape.label}
    </span>
  );
}
