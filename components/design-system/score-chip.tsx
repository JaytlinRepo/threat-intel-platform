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
import {
  bucketFromScore,
  SCORE_FLOOR_CRITICAL,
  SCORE_FLOOR_HIGH,
  SCORE_FLOOR_MEDIUM,
  SCORE_MAX,
} from "@/lib/scoring";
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
  /** 0..1000 */
  score: number;
  /** Uncertainty interval bounds, 0..1000. Optional; if omitted the band degenerates to a tick. */
  uncertaintyLow?: number;
  uncertaintyHigh?: number;
  /** 0..1 — fraction of expected evidence present */
  completeness: number;
  /** 0..1 — how well the score reflects the evidence (full variant "Confidence" gauge) */
  confidence?: number;
  /** Computed severity bucket. If omitted, derived from score. */
  severity?: ScoreSeverity;
  variant?: ScoreChipVariant;
  /** Header label for the full variant. Defaults to "Verdict". */
  label?: string;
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

// Bucket zone boundaries on the 0..1000 linear scale (as % of bar width).
const BUCKET_ZONE_BOUNDS: Record<"low" | "medium" | "high" | "critical", { start: number; end: number }> =
  {
    low: { start: 0, end: (SCORE_FLOOR_MEDIUM / SCORE_MAX) * 100 },
    medium: {
      start: (SCORE_FLOOR_MEDIUM / SCORE_MAX) * 100,
      end: (SCORE_FLOOR_HIGH / SCORE_MAX) * 100,
    },
    high: {
      start: (SCORE_FLOOR_HIGH / SCORE_MAX) * 100,
      end: (SCORE_FLOOR_CRITICAL / SCORE_MAX) * 100,
    },
    critical: { start: (SCORE_FLOOR_CRITICAL / SCORE_MAX) * 100, end: 100 },
  };

const BUCKET_DIVIDER_PCTS = [
  BUCKET_ZONE_BOUNDS.medium.start,
  BUCKET_ZONE_BOUNDS.high.start,
  BUCKET_ZONE_BOUNDS.critical.start,
];

function deriveSeverity(score: number): ScoreSeverity {
  return bucketFromScore(score);
}

function scorePct(score: number): number {
  return Math.max(0, Math.min(100, (score / SCORE_MAX) * 100));
}

export function ScoreChip({
  score,
  uncertaintyLow,
  uncertaintyHigh,
  completeness,
  confidence,
  severity,
  variant = "compact",
  label = "Verdict",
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
        <span className="font-mono tabular-nums text-[15px] font-semibold text-foreground">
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
          "inline-flex h-[2.375rem] items-center gap-2 rounded-md border border-foreground/10 bg-card px-2 py-1",
          href && "transition-colors hover:border-foreground/15",
          className
        )}
      >
        <div className="flex min-w-[2.75rem] flex-col items-start justify-center leading-none">
          <span className="font-mono text-[14px] font-medium tabular-nums text-foreground/85">
            {Math.round(score)}
          </span>
          <span className={cn("mt-0.5 text-[10px] uppercase tracking-[0.14em]", SEV_TEXT[bucket])}>
            {SEV_LABEL[bucket]}
          </span>
        </div>
        <UncertaintyBand
          score={score}
          low={uncertaintyLow}
          high={uncertaintyHigh}
          bucket={bucket}
          width={52}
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
        "flex w-full items-stretch justify-between gap-8 rounded-xl border border-foreground/10 bg-card px-6 py-5",
        href && "transition-colors hover:border-foreground/15",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</span>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="font-mono tabular-nums text-[44px] leading-none font-semibold text-foreground">
            {Math.round(score)}
          </span>
          {intervalText && (
            <span
              className="inline-flex items-baseline gap-1.5 text-foreground/60"
              title="How far the score would move if a source were added or dropped, or if the evidence disagreed more — not a probability that the true score lies in this range."
            >
              <span className="text-[11px] uppercase tracking-[0.14em]">threat spread</span>
              <span className="font-mono tabular-nums text-[16px]">{intervalText}</span>
            </span>
          )}
        </div>
        <span className={cn("mt-2 text-[15px] uppercase tracking-[0.18em]", SEV_TEXT[bucket])}>
          {SEV_LABEL[bucket]}
        </span>
        <div className="mt-4 w-full">
          <UncertaintyBand
            score={score}
            low={uncertaintyLow}
            high={uncertaintyHigh}
            bucket={bucket}
            height={8}
            showTicks
            fullWidth
          />
          <div className="mt-1.5 flex justify-between font-mono text-[12px] tabular-nums text-foreground/65">
            <span>0</span>
            <span>200</span>
            <span>500</span>
            <span>800</span>
            <span>1000</span>
          </div>
        </div>
      </div>

      {confidence != null && (
        <div className="flex shrink-0 flex-col items-center justify-center border-l border-foreground/10 pl-8">
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Confidence</span>
          <div className="mt-3">
            <CompletenessGauge
              value={confidence}
              size="lg"
              label={`Score confidence ${Math.round(confidence * 100)} percent`}
            />
          </div>
        </div>
      )}
    </Root>
  );
}

// Band — compact mode colors the uncertainty interval; full mode shows bucket
// zones on a linear 0..1000 scale with the score tick and uncertainty bracket.
function UncertaintyBand({
  score,
  low,
  high,
  bucket,
  width,
  height,
  showTicks = false,
  fullWidth = false,
}: {
  score: number;
  low?: number;
  high?: number;
  bucket: ScoreSeverity;
  width?: number;
  height: number;
  showTicks?: boolean;
  fullWidth?: boolean;
}) {
  const sc = scorePct(score);

  if (fullWidth) {
    const lo = low !== undefined ? scorePct(low) : sc;
    const hi = high !== undefined ? scorePct(high) : sc;
    return (
      <div className="relative w-full overflow-hidden rounded-full" style={{ height }}>
        <div className="absolute inset-0 bg-foreground/[0.06] dark:bg-black/40" />
        <div
          className={cn("absolute top-0 left-0 h-full opacity-90", SEV_BAND_BG[bucket])}
          style={{ width: `${sc}%` }}
        />
        {low !== undefined && high !== undefined && (
          <div
            className="absolute top-0 h-full border-x border-foreground/35 bg-primary/[0.06]"
            style={{ left: `${lo}%`, width: `${Math.max(0.5, hi - lo)}%` }}
            aria-hidden
          />
        )}
        {showTicks &&
          BUCKET_DIVIDER_PCTS.map((t) => (
            <div
              key={t}
              className="absolute top-0 h-full w-px bg-background/40"
              style={{ left: `${t}%` }}
            />
          ))}
        <div
          className="absolute top-[-3px] z-10 h-[calc(100%+6px)] w-[3px] rounded-full bg-primary shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
          style={{ left: `calc(${sc}% - 1.5px)` }}
        />
      </div>
    );
  }

  return (
    <div
      className="relative"
      style={{ width, height }}
    >
      <div className="absolute inset-0 rounded-full bg-foreground/[0.06] dark:bg-black/40" />
      <div
        className={cn("absolute top-0 h-full rounded-full opacity-90", SEV_BAND_BG[bucket])}
        style={{ left: "0%", width: `${Math.max(2, sc)}%` }}
      />
      <div
        className="absolute top-0 h-full w-[2px] bg-primary"
        style={{ left: `calc(${sc}% - 1px)` }}
      />
    </div>
  );
}
