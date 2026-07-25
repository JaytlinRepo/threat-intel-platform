/**
 * Severity as text color only — for dense list rows.
 * Full verdict surfaces still use ScoreChip.
 */

import type { Bucket } from "@/lib/types";
import { cn } from "@/lib/utils";

export const SEVERITY_TEXT_CLASS: Record<Bucket, string> = {
  critical: "text-[hsl(var(--sev-critical))]",
  high: "text-[hsl(var(--sev-high))]",
  medium: "text-[hsl(var(--sev-medium))]",
  low: "text-[hsl(var(--sev-low))]",
  benign: "text-[hsl(var(--sev-benign))]",
  unknown: "text-[hsl(var(--sev-unknown))]",
};

export function severityTextClass(severity: Bucket): string {
  return SEVERITY_TEXT_CLASS[severity];
}

export function severityShortLabel(severity: Bucket): string {
  if (severity === "benign") return "Benign";
  if (severity === "unknown") return "—";
  return severity;
}

/** Compact mono score + severity label for history / list rows. */
export function SeverityScoreMeta({
  score,
  severity,
  className,
}: {
  score: number;
  severity: Bucket;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono text-[10px] tabular-nums",
        className
      )}
    >
      <span className="text-foreground/70">{Math.round(score)}</span>
      <span
        className={cn(
          "uppercase tracking-[0.12em]",
          severityTextClass(severity)
        )}
      >
        {severityShortLabel(severity)}
      </span>
    </span>
  );
}
