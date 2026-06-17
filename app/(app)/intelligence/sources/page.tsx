"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { sourcesWithContributions } from "@/lib/source-contributions";
import { SourcePill } from "@/components/design-system";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ChevronRight } from "lucide-react";

// Sources — feeds and signals your org has contributed evidence through (§4.4).
// On-demand vendor enrichment (GreyNoise, VT, etc.) lives on indicator detail.
export default function SourcesTab() {
  const sources = useStore((s) => s.sources);
  const evidence = useStore((s) => s.evidence);
  const sorted = useMemo(
    () => sourcesWithContributions(sources, evidence),
    [sources, evidence]
  );

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">
            Sources your team has contributed through
          </h2>
          <TooltipInfo>
            Feeds, partners, internal telemetry, and analyst assertions that have contributed
            evidence to your indicators. On-demand vendor enrichment (GreyNoise, VirusTotal, etc.)
            is shown per indicator under Source resources — not listed here.
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Only sources with real evidence claims in your tenant. Reliability is learned from your
          outcomes — click a row to see what it contributed.
        </p>
      </header>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-card p-6 text-[14px] text-[#D6D8D8]/70">
          No contributing sources yet. Submit an indicator or run an integration sync — vendor
          enrichment on submit/detail does not create a source row here.
        </div>
      ) : (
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
      )}
    </div>
  );
}
