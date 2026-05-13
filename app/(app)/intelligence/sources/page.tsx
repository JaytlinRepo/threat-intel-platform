"use client";
import { useStore } from "@/lib/store";
import { SourcePill } from "@/components/design-system";

// Sources — per-tenant reliability (§4.4) + independence dimension (§4.2 L2).
export default function SourcesTab() {
  const sources = useStore((s) => s.sources);
  const sorted = [...sources].sort((a, b) => b.reliability - a.reliability);

  return (
    <div className="space-y-5">
      <p className="text-[13px] text-[#D6D8D8]/65 max-w-2xl">
        Reliability is learned per-tenant from ground truth (§4.4). The independence dimension drives
        the aggregation layer&apos;s discount factor — sources in the same dimension don&apos;t
        compound when they agree.
      </p>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
        <div className="grid grid-cols-[2fr_1fr_180px] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          <div>Source</div>
          <div>Reliability</div>
          <div>Independence dimension</div>
        </div>
        <ul className="divide-y divide-white/[0.06]">
          {sorted.map((s) => (
            <li
              key={s.id}
              className="grid grid-cols-[2fr_1fr_180px] gap-3 items-center px-5 py-4"
            >
              <div>
                <SourcePill
                  name={s.name}
                  category={s.category}
                  reliability={s.reliability}
                  isInternal={s.category === "internal"}
                  variant="expanded"
                />
                <div className="mt-1.5 text-[11px] text-[#D6D8D8]/55">{s.description}</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 max-w-[140px] overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full ${
                      s.category === "internal"
                        ? "bg-[hsl(var(--primary))]"
                        : s.reliability >= 0.8
                        ? "bg-[#D6D8D8]"
                        : s.reliability >= 0.5
                        ? "bg-[#D6D8D8]/55"
                        : "bg-[#D6D8D8]/30"
                    }`}
                    style={{ width: `${s.reliability * 100}%` }}
                  />
                </div>
                <span className="font-mono tabular-nums text-[12px] text-[#D6D8D8]">
                  {Math.round(s.reliability * 100)}%
                </span>
              </div>
              <span className="font-mono text-[11px] text-[#D6D8D8]/55">
                {s.independentDimension}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
