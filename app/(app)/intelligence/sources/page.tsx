"use client";
import Link from "next/link";
import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { sourcesWithContributions } from "@/lib/source-contributions";
import { SourcePill } from "@/components/design-system";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { APP_SECTION_TITLE } from "@/components/dashboard/dashboard-typography";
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
    <div className="space-y-3">
      <header className="flex max-w-2xl flex-wrap items-baseline gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className={APP_SECTION_TITLE}>Sources</h2>
          <TooltipInfo>
            Feeds, partners, internal telemetry, and analyst assertions that have contributed
            evidence to your indicators. Only sources with real evidence claims in your tenant —
            reliability is learned from your outcomes. On-demand vendor enrichment (GreyNoise,
            VirusTotal, etc.) is shown per indicator under Source resources — not listed here.
            Click a row to see what it contributed.
          </TooltipInfo>
        </div>
      </header>

      {sorted.length === 0 ? (
        <div className="rounded-lg border border-foreground/10 bg-card px-4 py-6 text-[14px] text-foreground/70">
          No contributing sources yet. Submit an indicator or run an integration sync — vendor
          enrichment on submit/detail does not create a source row here.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-foreground/10 bg-card">
          <div className="grid grid-cols-[2fr_1fr_180px_24px] gap-3 border-b border-foreground/10 bg-foreground/[0.03] px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-foreground/50">
            <div>Source</div>
            <div>Reliability</div>
            <div>Independence dimension</div>
            <div />
          </div>
          <ul className="divide-y divide-foreground/[0.06]">
            {sorted.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/intelligence/sources/${s.id}`}
                  className="grid grid-cols-[2fr_1fr_180px_24px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-foreground/[0.03]"
                >
                  <div>
                    <SourcePill
                      name={s.name}
                      category={s.category}
                      reliability={s.reliability}
                      isInternal={s.category === "internal"}
                      variant="expanded"
                    />
                    <div className="mt-1.5 text-[13px] text-foreground/70">{s.description}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 max-w-[140px] overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-black/40">
                      <div
                        className={`h-full rounded-full ${
                          s.category === "internal"
                            ? "bg-[hsl(var(--primary))]"
                            : s.reliability >= 0.8
                            ? "bg-primary"
                            : s.reliability >= 0.5
                            ? "bg-primary/55"
                            : "bg-primary/30"
                        }`}
                        style={{ width: `${s.reliability * 100}%` }}
                      />
                    </div>
                    <span className="font-mono tabular-nums text-[14px] text-foreground">
                      {Math.round(s.reliability * 100)}%
                    </span>
                  </div>
                  <span className="font-mono text-[13px] text-foreground/70">
                    {s.independentDimension}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-foreground/55" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
