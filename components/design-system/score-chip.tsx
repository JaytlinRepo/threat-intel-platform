// ScoreChip — design-system primitive.
//
// The unified "indicator reference" element: score, uncertainty interval, and
// completeness as a single visual unit. Used wherever an indicator is named in
// the platform — triage rows, indicator lists, case detail, search results,
// audit log, evidence cross-references.
//
// Severity is meaningful, not decorative (ui-vocabulary.md §color discipline):
// the numeral stays neutral mono, severity is carried by the band fill and the
// bucket label. The completeness gauge composes inline.
//
// Knows nothing about indicators as a domain object — takes score, uncertainty,
// completeness, and an optional severity bucket. Whatever surface uses it is
// responsible for picking those out of an indicator/verdict.

import Link from "next/link";
import { cn } from "@/lib/utils";
import { CompletenessGauge } from "./completeness-gauge";

export type ScoreSeverity =
  | "critical"
  | "high"
  | "medium"
  | "low"
  | "benign"
  | "unknown";

export type ScoreChipVariant = "compact" | "full" | "inline";

interface ScoreChipProps {
  /** 0..100 */
  score: number;
  /** Uncertainty interval bounds, 0..100. Optional; if omitted the band degenerates to a tick. */
  uncertaintyLow?: number;
  uncertaintyHigh?: number;
  /** 0..1 — fraction of expected evidence present */
  completeness: number;
  /** Computed severity bucket. If omitted, derived from score. */
  severity?: ScoreSeverity;
  variant?: ScoreChipVariant;
  /** Optional href — if provided, the chip is a Link, otherwise a span. */
  href?: string;
  className?: string;
}

const SEV_LABEL: Record<ScoreSeverity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  benign: "Benign",
  unknown: "Insufficient",
};

// Drives both the band fill and the bucket label color.
const SEV_TEXT: Record<ScoreSeverity, string> = {
  critical: "text-[hsl(var(--sev-critical))]",
  high: "text-[hsl(var(--sev-high))]",
  medium: "text-[hsl(var(--sev-medium))]",
  low: "text-[hsl(var(--sev-low))]",
  benign: "text-[hsl(var(--sev-benign))]",
  unknown: "text-[hsl(var(--sev-unknown))]",
};

const SEV_BAND_BG: Record<ScoreSeverity, string> = {
  critical: "bg-[hsl(var(--sev-critical))]",
  high: "bg-[hsl(var(--sev-high))]",
  medium: "bg-[hsl(var(--sev-medium))]",
  low: "bg-[hsl(var(--sev-low))]",
  benign: "bg-[hsl(var(--sev-benign))]",
  unknown: "bg-[hsl(var(--sev-unknown))]",
};

function deriveSeverity(score: number): ScoreSeverity {
  if (score >= 85) return "critical";
  if (score >= 70) return "high";
  if (score >= 45) return "medium";
  if (score >= 25) return "low";
  if (score >= 10) return "benign";
  return "unknown";
}

export function ScoreChip({
  score,
  uncertaintyLow,
  uncertaintyHigh,
  completeness,
  severity,
  variant = "compact",
  href,
  className,
}: ScoreChipProps) {
  const bucket = severity ?? deriveSeverity(score);
  const Root: any = href ? Link : "span";
  const rootProps = href ? { href } : {};

  if (variant === "inline") {
    return (
      <Root
        {...rootProps}
        className={cn(
          "inline-flex items-center gap-1 align-middle",
          href && "hover:underline underline-offset-2",
          className
        )}
      >
        <span className="font-mono tabular-nums text-[15px] font-semibold text-[#D6D8D8]">
          {Math.round(score)}
        </span>
        <span className={cn("text-[12px] uppercase tracking-[0.18em]", SEV_TEXT[bucket])}>
          {SEV_LABEL[bucket]}
        </span>
        <CompletenessGauge value={completeness} size="xs" showValue={false} />
      </Root>
    );
  }

  if (variant === "compact") {
    return (
      <Root
        {...rootProps}
        className={cn(
          "inline-flex items-center gap-3 rounded-md border border-white/10 bg-card px-2.5 py-1.5",
          href && "transition-colors hover:border-white/15",
          className
        )}
      >
        <div className="flex flex-col items-start">
          {/* Smaller + medium weight so the row's REL number wins the eye
             (the page is ranked by relevance; the verdict is secondary). */}
          <span className="font-mono tabular-nums text-[14px] leading-none font-medium text-[#D6D8D8]/85">
            {Math.round(score)}
          </span>
          <span className={cn("mt-0.5 text-[11px] uppercase tracking-[0.18em]", SEV_TEXT[bucket])}>
            {SEV_LABEL[bucket]}
          </span>
        </div>
        <UncertaintyBand
          score={score}
          low={uncertaintyLow}
          high={uncertaintyHigh}
          bucket={bucket}
          width={68}
          height={4}
        />
        <CompletenessGauge value={completeness} size="sm" showValue={false} />
      </Root>
    );
  }

  // variant === "full" — header layout for indicator detail.
  const intervalText =
    uncertaintyLow !== undefined && uncertaintyHigh !== undefined
      ? `${Math.round(uncertaintyLow)}–${Math.round(uncertaintyHigh)}`
      : null;

  return (
    <Root
      {...rootProps}
      className={cn(
        "inline-flex items-stretch gap-6 rounded-xl border border-white/10 bg-card p-5",
        href && "transition-colors hover:border-white/15",
        className
      )}
    >
      <div className="flex flex-col">
        <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Verdict</span>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono tabular-nums text-[32px] leading-none font-semibold text-[#D6D8D8]">
            {Math.round(score)}
          </span>
          {intervalText && (
            <span className="font-mono tabular-nums text-[14px] text-[#D6D8D8]/70">
              ({intervalText})
            </span>
          )}
        </div>
        <span className={cn("mt-2 text-[14px] uppercase tracking-[0.18em]", SEV_TEXT[bucket])}>
          {SEV_LABEL[bucket]}
        </span>
        <div className="mt-3">
          <UncertaintyBand
            score={score}
            low={uncertaintyLow}
            high={uncertaintyHigh}
            bucket={bucket}
            width={220}
            height={6}
            showTicks
          />
          <div className="mt-1 flex justify-between font-mono text-[12px] tabular-nums text-[#D6D8D8]/65">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center border-l border-white/10 pl-6">
        <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">Complete</span>
        <div className="mt-2">
          <CompletenessGauge value={completeness} size="lg" />
        </div>
      </div>
    </Root>
  );
}

// Band — horizontal mini-bar showing the uncertainty interval with the score
// position as a tick. Severity color fills the band region.
function UncertaintyBand({
  score,
  low,
  high,
  bucket,
  width,
  height,
  showTicks = false,
}: {
  score: number;
  low?: number;
  high?: number;
  bucket: ScoreSeverity;
  width: number;
  height: number;
  showTicks?: boolean;
}) {
  const clamped = (n: number) => Math.max(0, Math.min(100, n));
  const lo = low !== undefined ? clamped(low) : clamped(score);
  const hi = high !== undefined ? clamped(high) : clamped(score);
  const sc = clamped(score);
  return (
    <div className="relative" style={{ width, height }}>
      {/* Track */}
      <div className="absolute inset-0 rounded-full bg-white/[0.06]" />
      {/* Severity band — width = interval, color = bucket */}
      <div
        className={cn("absolute top-0 h-full rounded-full opacity-70", SEV_BAND_BG[bucket])}
        style={{ left: `${lo}%`, width: `${Math.max(2, hi - lo)}%` }}
      />
      {/* Score tick — neutral, on top of the band */}
      <div
        className="absolute top-0 h-full w-[2px] bg-[#D6D8D8]"
        style={{ left: `calc(${sc}% - 1px)` }}
      />
      {showTicks &&
        [25, 50, 75].map((t) => (
          <div
            key={t}
            className="absolute top-0 h-full w-px bg-[#D6D8D8]/30"
            style={{ left: `${t}%` }}
          />
        ))}
    </div>
  );
}
