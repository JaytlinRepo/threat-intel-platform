// Sparkline — design-system primitive.
//
// A small line chart for showing a metric's recent trajectory inside dense
// surfaces (stat tiles, table rows, list summaries). Knows nothing about the
// metric — takes a numeric series and a color, renders SVG.
//
// Conventions:
//   - Y-axis auto-scales to the series range (with a small floor so flat
//     series still show a line near the middle, not the edge).
//   - Last data point gets an end-cap dot — small visual anchor for "this is
//     where we are now."
//   - Optional area fill at low opacity beneath the line.
//   - Renders deterministically from the input — safe for SSR.
//
// Use sparingly: per the ui-vocabulary doc, motion + visual chrome is reserved
// for the focal point. Sparklines are static structural information, which
// fits "calm density."

import { cn } from "@/lib/utils";

interface SparklineProps {
  /** The series of values (oldest to newest). Minimum 2 points. */
  values: number[];
  /** Pixel width of the rendered SVG. Default 80. */
  width?: number;
  /** Pixel height of the rendered SVG. Default 18. */
  height?: number;
  /** CSS color (var, hex, or hsl). Default neutral text color at low alpha. */
  color?: string;
  /** Whether to fill under the line. Default false. */
  fill?: boolean;
  /** Whether to draw the end-cap dot on the last point. Default true. */
  endDot?: boolean;
  /** Extra class on the wrapping span. */
  className?: string;
  /** ARIA label override for screen readers. */
  label?: string;
}

export function Sparkline({
  values,
  width = 80,
  height = 18,
  color = "currentColor",
  fill = false,
  endDot = true,
  className,
  label,
}: SparklineProps) {
  if (!values || values.length < 2) {
    return (
      <span
        aria-hidden
        className={cn("inline-block align-middle", className)}
        style={{ width, height }}
      />
    );
  }

  // Pad the series range so flat lines don't collapse to a single point.
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  // Margin so the line doesn't touch the SVG edges (end-cap dot needs room).
  const padX = 2;
  const padY = 2;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = values.map((v, i) => {
    const x = padX + (innerW * i) / (values.length - 1);
    // Invert Y because SVG Y grows downward; higher value → smaller Y.
    const y = padY + innerH - ((v - min) / range) * innerH;
    return [x, y] as const;
  });

  const pathD = points
    .map(([x, y], i) => (i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`))
    .join(" ");

  // Area fill — closes the path along the bottom edge.
  const areaD =
    `${pathD} L ${padX + innerW} ${padY + innerH} L ${padX} ${padY + innerH} Z`;

  const [endX, endY] = points[points.length - 1];

  const ariaLabel =
    label ??
    `Trend ${values[0]} to ${values[values.length - 1]}, ${values.length} points`;

  return (
    <svg
      role="img"
      aria-label={ariaLabel}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={cn("inline-block align-middle", className)}
      style={{ color }}
    >
      {fill && (
        <path d={areaD} fill={color} opacity="0.12" />
      )}
      <path
        d={pathD}
        fill="none"
        stroke={color}
        strokeWidth={1.2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {endDot && (
        <circle cx={endX} cy={endY} r={1.6} fill={color} />
      )}
    </svg>
  );
}
