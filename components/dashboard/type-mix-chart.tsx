"use client";

import type { IndicatorType } from "@/lib/types";

const TYPE_LABELS: Record<IndicatorType, string> = {
  ip: "IP",
  domain: "Domain",
  url: "URL",
  hash_sha256: "SHA-256",
  hash_md5: "MD5",
  email: "Email",
};

const TYPE_COLORS: Record<IndicatorType, string> = {
  ip: "rgb(125 211 252)",
  domain: "rgb(52 211 153)",
  url: "rgb(251 191 36)",
  hash_sha256: "rgb(167 139 250)",
  hash_md5: "rgb(244 114 182)",
  email: "rgb(248 113 113)",
};

export interface TypeMixChartProps {
  mix: Record<IndicatorType, number>;
  title?: string;
}

export function TypeMixChart({
  mix,
  title = "Indicator type mix",
}: TypeMixChartProps) {
  const rows = (Object.entries(mix) as Array<[IndicatorType, number]>)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);

  const total = rows.reduce((s, [, c]) => s + c, 0);
  const chartW = 400;
  const chartH = 28;
  let x = 0;

  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="mb-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
        {title}
      </div>
      {total === 0 ? (
        <p className="text-[13px] text-[#D6D8D8]/65">No arrivals in this window.</p>
      ) : (
        <>
          <svg
            viewBox={`0 0 ${chartW} ${chartH}`}
            className="block w-full rounded-md"
            style={{ height: chartH }}
            role="img"
            aria-label={title}
          >
            {rows.map(([type, count]) => {
              const w = (count / total) * chartW;
              const rect = (
                <rect
                  key={type}
                  x={x}
                  y={0}
                  width={w}
                  height={chartH}
                  fill={TYPE_COLORS[type]}
                  opacity={0.9}
                />
              );
              x += w;
              return rect;
            })}
          </svg>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {rows.map(([type, count]) => (
              <li key={type} className="inline-flex items-center gap-1.5 text-[12px] text-[#D6D8D8]/75">
                <span
                  className="inline-block h-2 w-2 rounded-[2px]"
                  style={{ backgroundColor: TYPE_COLORS[type] }}
                />
                <span>{TYPE_LABELS[type]}</span>
                <span className="font-mono tabular-nums text-[#D6D8D8]/55">
                  {count} · {Math.round((count / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
