"use client";

import type { SourceObservationRow } from "@/lib/indicator-observations";
import { cn, formatObservedAt, relativeTime } from "@/lib/utils";

function ObservedAtCell({ at }: { at?: string }) {
  if (!at) {
    return <span className="text-[13px] text-foreground/65">—</span>;
  }
  return (
    <div className="space-y-0.5">
      <div className="text-[13px] text-foreground/85">{relativeTime(at)}</div>
      <div className="text-[11px] text-foreground/65 tabular-nums" title={at}>
        {formatObservedAt(at)}
      </div>
    </div>
  );
}

export function SourceObservationBreakdown({
  rows,
  className,
  emptyMessage = "No per-source observation data yet.",
}: {
  rows: SourceObservationRow[];
  className?: string;
  emptyMessage?: string;
}) {
  if (rows.length === 0) {
    return <p className="text-[13px] text-foreground/60">{emptyMessage}</p>;
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-foreground/10",
        className
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-x-4 gap-y-0 border-b border-foreground/10 bg-foreground/[0.02] px-4 py-2 text-[11px] uppercase tracking-widest text-foreground/55">
        <div>Source</div>
        <div className="text-right">Observations</div>
        <div className="text-right min-w-[7.5rem]">First in network</div>
        <div className="text-right min-w-[7.5rem]">Last in network</div>
      </div>
      <ul className="divide-y divide-foreground/[0.06]">
        {rows.map((row) => {
          const label = row.integrationLabel ?? row.sourceName;
          const key = row.integrationId ?? row.sourceId;
          return (
            <li
              key={key}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-4 gap-y-0 px-4 py-2.5 text-[14px]"
            >
              <div className="min-w-0">
                <div className="font-medium text-foreground truncate">{label}</div>
                {row.integrationLabel && row.integrationLabel !== row.sourceName && (
                  <div className="truncate text-[12px] text-foreground/55">{row.sourceName}</div>
                )}
              </div>
              <div className="text-right font-mono tabular-nums text-foreground shrink-0">
                {row.count}
              </div>
              <div className="text-right shrink-0 min-w-[7.5rem]">
                <ObservedAtCell at={row.firstObservedAt} />
              </div>
              <div className="text-right shrink-0 min-w-[7.5rem]">
                <ObservedAtCell at={row.lastObservedAt} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
