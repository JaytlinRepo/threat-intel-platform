"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { SourcePill } from "@/components/design-system";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ChevronRight } from "lucide-react";

// Sources — per-tenant reliability (§4.4) + independence dimension (§4.2 L2).
export default function SourcesTab() {
  const sources = useStore((s) => s.sources);
  const sorted = [...sources].sort((a, b) => b.reliability - a.reliability);

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">
            Where your data comes from
          </h2>
          <TooltipInfo>
            Every feed and internal signal contributing evidence to your indicators. Reliability is
            learned per-tenant from your own outcomes — a feed that&apos;s 92% reliable for you
            might be 70% reliable elsewhere.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Feeds and signals contributing evidence. Click any source to see its contributions.
        </p>
      </header>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-card">
        <div className="grid grid-cols-[2fr_1fr_180px_24px] gap-3 border-b border-white/10 bg-white/[0.03] px-5 py-3 text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          <div>Source</div>
          <div>Reliability</div>
          <div>Independence dimension</div>
          <div />
        </div>
        <ul className="divide-y divide-white/[0.06]">
          {sorted.map((s) => (
            <li key={s.id}>
              <Link
                href={`/intelligence/sources/${s.id}`}
                className="grid grid-cols-[2fr_1fr_180px_24px] gap-3 items-center px-5 py-4 hover:bg-white/[0.03] transition-colors"
              >
                <div>
                  <SourcePill
                    name={s.name}
                    category={s.category}
                    reliability={s.reliability}
                    isInternal={s.category === "internal"}
                    variant="expanded"
                  />
                  <div className="mt-1.5 text-[13px] text-[#D6D8D8]/70">{s.description}</div>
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
                  <span className="font-mono tabular-nums text-[14px] text-[#D6D8D8]">
                    {Math.round(s.reliability * 100)}%
                  </span>
                </div>
                <span className="font-mono text-[13px] text-[#D6D8D8]/70">
                  {s.independentDimension}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-[#D6D8D8]/55" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
