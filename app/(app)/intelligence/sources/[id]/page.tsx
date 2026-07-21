"use client";

// Source record — turns the Sources row from a dead end into a navigable
// surface. Shows the feed's metadata + every indicator it has contributed
// evidence about, with the analyst's primary question answered inline:
// "is this feed earning its place?"

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { EntityLink } from "@/components/shell/entity-overlay";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  indicatorsContributedBySource,
  isEnrichmentSource,
  isSourceContributionEvidence,
} from "@/lib/source-contributions";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { verdictChipProps } from "@/lib/scoring";
import { ScoreChip, SourcePill } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { relativeTime } from "@/lib/utils";

export default function SourceRecord() {
  const params = useParams<{ id: string }>();
  const sources = useStore((s) => s.sources);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const dispositions = useStore((s) => s.dispositions);
  const sourcesById = useSourcesMap();

  const source = sources.find((s) => s.id === params.id);

  const { contributed, blocksContributed, falsePositives } = useMemo(() => {
    if (!source) {
      return { contributed: [], blocksContributed: 0, falsePositives: 0 };
    }
    if (isEnrichmentSource(source)) {
      return { contributed: [], blocksContributed: 0, falsePositives: 0 };
    }

    const indicatorIds = indicatorsContributedBySource(source.id, evidence);
    const contributed = indicators
      .filter((i) => indicatorIds.has(i.id))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

    // Outcomes attributable to indicators this source touched.
    let blocks = 0;
    let fps = 0;
    for (const d of dispositions) {
      if (!indicatorIds.has(d.indicatorId)) continue;
      if (d.outcome === "blocked") blocks += 1;
      else if (d.outcome === "false_positive") fps += 1;
    }
    return { contributed, blocksContributed: blocks, falsePositives: fps };
  }, [source, indicators, evidence, dispositions]);

  if (!source || isEnrichmentSource(source)) {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/sources"
          className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sources
        </Link>
        <p className="text-[14px] text-foreground/70">
          {source
            ? "Vendor enrichment APIs are shown per indicator under Source resources, not as tenant sources."
            : "Source not found."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <Link
        href="/intelligence/sources"
        className="inline-flex items-center gap-1.5 text-[14px] text-foreground/70 hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to sources
      </Link>

      <header className="space-y-3">
        <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">Source</div>
        <SourcePill
          name={source.name}
          category={source.category}
          reliability={source.reliability}
          isInternal={source.category === "internal"}
          variant="expanded"
        />
        <p className="text-[14px] leading-relaxed text-foreground/85 max-w-2xl">
          {source.description}
        </p>
      </header>

      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Reliability" value={`${Math.round(source.reliability * 100)}%`} />
        <StatCard label="Indicators touched" value={String(contributed.length)} />
        <StatCard label="Blocks contributed" value={String(blocksContributed)} tone="emerald" />
        <StatCard label="False positives" value={String(falsePositives)} tone="amber" />
      </section>

      <section>
        <div className="mb-3">
          <h3 className="text-[16px] font-medium text-foreground">
            Contributing to · {contributed.length} indicator{contributed.length === 1 ? "" : "s"}
          </h3>
          <p className="mt-0.5 text-[13px] text-foreground/70">
            Indicators where {source.name} has provided at least one contributed evidence claim
            (submissions, feeds, or internal telemetry — not on-demand enrichment).
          </p>
        </div>

        {contributed.length === 0 ? (
          <div className="rounded-xl border border-foreground/10 bg-card p-6 text-[14px] text-foreground/70">
            No indicators yet — this source has been configured but has not yet contributed
            evidence.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-foreground/10 bg-card">
            <ul className="divide-y divide-foreground/[0.06]">
              {contributed.slice(0, 30).map((i) => {
                const ev = evidence.filter(
                  (e) =>
                    e.subjectId === i.id &&
                    e.sourceId === source.id &&
                    isSourceContributionEvidence(e)
                );
                const verdict = computeIndicatorVerdict(i, ev, sourcesById);
                return (
                  <li key={i.id}>
                    <EntityLink
                      kind="indicator"
                      id={i.id}
                      className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-3 hover:bg-foreground/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[14px] text-foreground truncate">
                            {i.value}
                          </span>
                          <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                            {i.type}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-[12px] text-foreground/65 capitalize">
                          {i.activityClass.replace(/_/g, " ")} · {relativeTime(i.createdAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                        <ArrowUpRight className="h-3 w-3 text-foreground/55" />
                      </div>
                    </EntityLink>
                  </li>
                );
              })}
            </ul>
            {contributed.length > 30 && (
              <div className="border-t border-foreground/10 px-5 py-2.5 text-[12px] text-foreground/65">
                Showing 30 of {contributed.length} — open Workbench to filter the full set.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "amber";
}) {
  const cls = tone === "emerald" ? "text-emerald-300" : tone === "amber" ? "text-amber-800 dark:text-amber-300" : "text-foreground";
  return (
    <div className="rounded-xl border border-foreground/10 bg-card p-4">
      <div className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">{label}</div>
      <div className={`mt-2 font-mono text-[22px] font-semibold tabular-nums ${cls}`}>{value}</div>
    </div>
  );
}
