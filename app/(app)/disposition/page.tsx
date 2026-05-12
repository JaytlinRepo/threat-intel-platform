"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { relativeTime } from "@/lib/utils";

export default function DispositionPage() {
  const { dispositions, indicators } = useStore();

  const total = dispositions.length;
  const blocked = dispositions.filter((d) => d.outcome === "blocked").length;
  const bypassed = dispositions.filter((d) => d.outcome === "bypassed").length;
  const noEncounter = dispositions.filter((d) => d.outcome === "no_encounter").length;
  const blockRate = blocked + bypassed === 0 ? 0 : blocked / (blocked + bypassed);

  const byCause: Record<string, number> = {};
  for (const d of dispositions) {
    if (d.bypassCause) byCause[d.bypassCause] = (byCause[d.bypassCause] ?? 0) + 1;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Tracked" value={total.toString()} />
        <StatCard label="Blocked" value={blocked.toString()} accent="text-emerald-700" />
        <StatCard label="Bypassed" value={bypassed.toString()} accent="text-red-700" />
        <StatCard label="No encounter" value={noEncounter.toString()} accent="text-neutral-500" />
        <StatCard label="Block rate" value={`${(blockRate * 100).toFixed(0)}%`} emphasized />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10">
        <div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
            All dispositions · {dispositions.length}
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <ul className="divide-y divide-neutral-100">
              {dispositions.map((d) => {
                const i = indicators.find((x) => x.id === d.indicatorId);
                return (
                  <li key={d.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/indicators/${d.indicatorId}`}
                          className="font-mono text-[14px] text-neutral-900 hover:underline"
                        >
                          {i?.value ?? d.indicatorId}
                        </Link>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                          <Badge variant="outline" className="uppercase tracking-widest text-[10px]">
                            {d.controlKind}
                          </Badge>
                          <Badge
                            variant={
                              d.outcome === "blocked"
                                ? "secondary"
                                : d.outcome === "bypassed"
                                ? "destructive"
                                : "outline"
                            }
                            className="text-[10px] uppercase tracking-widest"
                          >
                            {d.outcome.replace(/_/g, " ")}
                          </Badge>
                          {d.bypassCause && (
                            <Badge
                              variant="outline"
                              className="border-amber-200 bg-amber-50 text-amber-700 text-[10px] capitalize"
                            >
                              {d.bypassCause.replace(/_/g, " ")}
                            </Badge>
                          )}
                          <span className="text-neutral-500">{relativeTime(d.deployedAt)}</span>
                          <span className="text-neutral-300">·</span>
                          <span className="font-mono tabular-nums text-neutral-500">
                            enc {d.encounterCount} · blk {d.blockCount}
                          </span>
                        </div>
                        {d.notes && (
                          <p className="mt-2 text-[12px] leading-relaxed text-neutral-600">
                            {d.notes}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
              {dispositions.length === 0 && (
                <li className="px-5 py-16 text-center text-[13px] text-neutral-500">
                  No dispositions yet.
                </li>
              )}
            </ul>
          </div>
        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-neutral-200 bg-white p-6">
            <div className="text-[11px] uppercase tracking-[0.18em] text-neutral-500">
              Bypass causes · {Object.keys(byCause).length}
            </div>
            <div className="mt-4 space-y-2">
              {Object.keys(byCause).length === 0 ? (
                <div className="text-[13px] text-neutral-500">No bypasses recorded.</div>
              ) : (
                Object.entries(byCause)
                  .sort((a, b) => b[1] - a[1])
                  .map(([cause, count]) => (
                    <div
                      key={cause}
                      className="flex items-center justify-between rounded-md border border-neutral-200 bg-neutral-50/60 px-3 py-2"
                    >
                      <span className="text-[12.5px] capitalize text-neutral-900">
                        {cause.replace(/_/g, " ")}
                      </span>
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {count}
                      </Badge>
                    </div>
                  ))
              )}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent = "text-neutral-900",
  emphasized = false,
}: {
  label: string;
  value: string;
  accent?: string;
  emphasized?: boolean;
}) {
  return (
    <div
      className={
        emphasized
          ? "rounded-xl border border-neutral-300 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
          : "rounded-xl border border-neutral-200 bg-white p-5"
      }
    >
      <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</div>
      <div className={`mt-4 font-mono text-[32px] leading-none font-semibold tabular-nums tracking-tight ${accent}`}>
        {value}
      </div>
    </div>
  );
}
