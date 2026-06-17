"use client";

export interface RankedBarRow {
  id: string;
  label: string;
  count: number;
}

export interface RankedBarChartProps {
  title: string;
  rows: RankedBarRow[];
  color?: string;
  emptyMessage?: string;
}

export function RankedBarChart({
  title,
  rows,
  color = "rgb(125 211 252)",
  emptyMessage = "No data in this window.",
}: RankedBarChartProps) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  const chartW = 400;
  const rowH = 28;
  const padLeft = 120;
  const padRight = 36;
  const barArea = chartW - padLeft - padRight;
  const chartH = Math.max(rows.length * rowH + 16, 48);

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        {title}
      </div>
      {rows.length === 0 ? (
        <p className="text-[13px] text-[#D6D8D8]/65">{emptyMessage}</p>
      ) : (
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="block w-full"
          style={{ height: chartH }}
          role="img"
          aria-label={title}
        >
          {rows.map((row, i) => {
            const y = 8 + i * rowH;
            const w = (row.count / max) * barArea;
            return (
              <g key={row.id}>
                <text
                  x={0}
                  y={y + rowH / 2}
                  dominantBaseline="middle"
                  fontSize={12}
                  fill="rgba(214, 216, 216, 0.8)"
                >
                  {truncateLabel(row.label, 16)}
                </text>
                <rect
                  x={padLeft}
                  y={y + 6}
                  width={Math.max(w, row.count > 0 ? 4 : 0)}
                  height={rowH - 12}
                  rx={3}
                  fill={color}
                  opacity={0.85}
                />
                <text
                  x={padLeft + barArea + 6}
                  y={y + rowH / 2}
                  dominantBaseline="middle"
                  fontSize={11}
                  fontFamily="ui-monospace, monospace"
                  fill="rgba(214, 216, 216, 0.65)"
                >
                  {row.count}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function truncateLabel(label: string, max: number): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}
