"use client";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";

export default function SourcesPage() {
  const sources = useStore((s) => s.sources);
  const sorted = [...sources].sort((a, b) => b.reliability - a.reliability);
  const avg = sources.length === 0 ? 0 : sources.reduce((s, x) => s + x.reliability, 0) / sources.length;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard label="Sources" value={sources.length.toString()} />
          <StatCard label="Avg reliability" value={`${(avg * 100).toFixed(0)}%`} />
          <StatCard label="External feeds" value={sources.filter((s) => s.category === "feed" || s.category === "vendor" || s.category === "open_source" || s.category === "partner").length.toString()} />
          <StatCard label="Internal" value={sources.filter((s) => s.category === "internal" || s.category === "human").length.toString()} />
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <div className="grid grid-cols-[1.6fr_140px_220px_1fr] gap-4 border-b border-neutral-200 bg-neutral-50/60 px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-neutral-500">
          <div>Name</div>
          <div>Category</div>
          <div>Reliability · this tenant</div>
          <div>Independence dimension</div>
        </div>
        <ul className="divide-y divide-neutral-100">
          {sorted.map((s) => (
            <li
              key={s.id}
              className="grid grid-cols-[1.6fr_140px_220px_1fr] gap-4 items-center px-5 py-4"
            >
              <div>
                <div className="text-[14px] font-medium text-neutral-900">{s.name}</div>
                <div className="mt-0.5 text-[12px] text-neutral-500">{s.description}</div>
              </div>
              <Badge variant="outline" className="text-[10px] uppercase tracking-widest capitalize w-fit">
                {s.category}
              </Badge>
              <div className="flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full bg-neutral-900"
                    style={{ width: `${s.reliability * 100}%` }}
                  />
                </div>
                <span className="font-mono text-[12px] tabular-nums w-10 text-right text-neutral-900">
                  {(s.reliability * 100).toFixed(0)}%
                </span>
              </div>
              <span className="font-mono text-[11px] text-neutral-500">{s.independentDimension}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5">
      <div className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">{label}</div>
      <div className="mt-4 font-mono text-[32px] leading-none font-semibold tabular-nums tracking-tight text-neutral-900">
        {value}
      </div>
    </div>
  );
}
