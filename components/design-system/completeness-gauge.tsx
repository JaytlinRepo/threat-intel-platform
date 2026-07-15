// CompletenessGauge — design-system primitive.
//
// Renders evidence completeness (0–1) as a circular SVG arc. The arc colors
// amber when value < 0.5 — the amber IS the low-confidence signal, no triangle,
// no dashed outline (per ui-vocabulary.md §primitives, §color discipline).
//
// Knows nothing about indicators, verdicts, or surfaces. Takes a value and a
// size; renders. Composes inside ScoreChip at every size below `lg`.

import { cn } from "@/lib/utils";

export type CompletenessGaugeSize = "xs" | "sm" | "md" | "lg";

interface CompletenessGaugeProps {
  /** 0..1 — fraction of expected evidence present */
  value: number;
  size?: CompletenessGaugeSize;
  /** Render the numeric percentage inside the arc. Defaults to true at md+, false below. */
  showValue?: boolean;
  /** Forwarded to the wrapper for tooltip parents */
  className?: string;
  /** Optional ARIA label override */
  label?: string;
}

const SIZE_PX: Record<CompletenessGaugeSize, number> = {
  xs: 12,
  sm: 20,
  md: 32,
  lg: 64,
};

// Stroke width scales with size — thinner at small sizes so the arc stays legible.
const STROKE: Record<CompletenessGaugeSize, number> = {
  xs: 2,
  sm: 2.5,
  md: 3,
  lg: 5,
};

const LOW_THRESHOLD = 0.5;

export function CompletenessGauge({
  value,
  size = "sm",
  showValue,
  className,
  label,
}: CompletenessGaugeProps) {
  const px = SIZE_PX[size];
  const strokeWidth = STROKE[size];
  const radius = (px - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, value));
  const dashOffset = circumference * (1 - clamped);
  const isLow = clamped < LOW_THRESHOLD;

  // Default showValue: visible at md and lg, hidden at xs/sm where there's no
  // room for legible text inside the arc.
  const valueVisible = showValue ?? (size === "md" || size === "lg");

  const pct = Math.round(clamped * 100);
  const ariaLabel =
    label ?? `Completeness ${pct} percent${isLow ? " — low confidence" : ""}`;

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      className={cn("relative inline-flex shrink-0", className)}
      style={{ width: px, height: px }}
    >
      <svg
        width={px}
        height={px}
        viewBox={`0 0 ${px} ${px}`}
        // Rotate so the arc starts at 12 o'clock and fills clockwise.
        style={{ transform: "rotate(-90deg)" }}
      >
        {/* Track — foreground-tinted so it reads on light and dark surfaces */}
        <circle
          cx={px / 2}
          cy={px / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-foreground/15"
        />
        {/* Fill arc */}
        <circle
          cx={px / 2}
          cy={px / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={cn(
            "transition-[stroke-dashoffset] duration-200 ease-out",
            isLow ? "stroke-amber-500 dark:stroke-amber-400" : "stroke-foreground"
          )}
        />
      </svg>
      {valueVisible && (
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center font-mono tabular-nums",
            size === "md" ? "text-[12px]" : "text-[14px]",
            isLow ? "text-amber-700 dark:text-amber-300" : "text-foreground"
          )}
        >
          {pct}
        </span>
      )}
    </span>
  );
}
