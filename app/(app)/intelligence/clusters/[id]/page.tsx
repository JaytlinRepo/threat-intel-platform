"use client";

// Cluster detail — one materialized grouping with its members, bridging signal,
// time range, and one-click open in graph view.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeClusters, type ComputedCluster } from "@/lib/clusters";
import { dimensionLabel } from "@/lib/custom-clusters";
import { computeVerdict, verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { relativeTime, cn } from "@/lib/utils";
import {
  ArrowLeft,
  ChevronDown,
  Eye,
  GitBranch,
  Layers,
  Network,
  Sparkles,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";

const ICON_BY_KIND = {
  infrastructure: Network,
  artifact: GitBranch,
  emergent: Sparkles,
  custom: SlidersHorizontal,
  attribution: Network,
  behavioral: Workflow,
  source: Layers,
};

const BRIDGE_TYPE_LABEL: Record<ComputedCluster["bridgeType"], string> = {
  infra_fingerprint: "Infrastructure fingerprint",
  transitive_artifact: "Transitive artifact bridge",
  graph_path: "Hidden graph path",
  campaign_choreography: "Campaign choreography",
  composite_weak_signals: "Composite weak signals",
  cross_dimension: "Cross-dimension convergence",
  attribution_overlap: "Attribution overlap",
  activity_window: "Activity window",
  source_pipeline: "Source pipeline",
  user_defined: "Analyst-defined rule",
};

export default function ClusterDetailPage() {
  const params = useParams<{ id: string }>();
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const groups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const clusters = useMemo(
    () => computeClusters(indicators, evidence, sources, groups, clusterDefinitions),
    [indicators, evidence, sources, groups, clusterDefinitions]
  );
  const cluster = clusters.find((c) => c.id === params.id);

  if (!cluster) {
    return (
      <div className="space-y-4">
        <Link
          href="/intelligence/clusters"
          className="inline-flex items-center gap-1.5 text-[15px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All clusters
        </Link>
        <p className="text-[15px] text-[#D6D8D8]/70">Cluster not found or no longer computed.</p>
      </div>
    );
  }

  const Icon = ICON_BY_KIND[cluster.kind];
  const members = cluster.indicatorIds
    .map((id) => indicators.find((i) => i.id === id)!)
    .filter(Boolean);
  const tg = cluster.threatGroupId
    ? groups.find((g) => g.id === cluster.threatGroupId)
    : undefined;

  return (
    <div className="space-y-6">
      <Link
        href="/intelligence/clusters"
        className="inline-flex items-center gap-1.5 text-[14px] text-[#D6D8D8]/70 hover:text-[#D6D8D8]"
      >
        <ArrowLeft className="h-3 w-3" />
        All clusters
      </Link>

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-[#D6D8D8]/70" />
            <span className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
              {cluster.kind}
            </span>
          </div>
          <h2 className="text-[20px] font-medium tracking-tight text-[#D6D8D8]">{cluster.label}</h2>
          <p className="text-[14px] text-[#D6D8D8]/70">
            <span className="text-[#D6D8D8]/55">Linked by · </span>
            {cluster.bridge}
          </p>
          <p className="text-[12px] uppercase tracking-[0.16em] text-[#D6D8D8]/55">
            {BRIDGE_TYPE_LABEL[cluster.bridgeType]}
            {cluster.discoveryScore != null && (
              <span className="ml-2 font-mono text-violet-200/90">
                · {Math.round(cluster.discoveryScore * 100)}% association strength
              </span>
            )}
          </p>
          {tg && (
            <Link
              href={`/intelligence/threat-groups/${tg.id}`}
              className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[12px] uppercase tracking-widest text-amber-300 hover:bg-amber-400/15"
            >
              <GitBranch className="h-2.5 w-2.5" />
              attributed candidate · {tg.canonicalName}
            </Link>
          )}
        </div>
        {tg && (
          <Link
            href={`/intelligence/graph?focal=${tg.id}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D6D8D8]/30 bg-white/[0.03] px-3 py-1.5 text-[14px] text-[#D6D8D8] hover:border-[#D6D8D8]/60"
            title="See this cluster's relationships in the graph view"
          >
            <Network className="h-3.5 w-3.5" />
            See in graph view
          </Link>
        )}
      </header>

      {/* Stats */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Indicators" value={cluster.indicatorIds.length.toString()} />
        <Stat
          label="Internal hits"
          value={members.filter((m) => m.internalObservation).length.toString()}
          accent={cluster.hasInternal}
        />
        <Stat label="First seen" value={relativeTime(cluster.firstSeen)} />
        <Stat label="Last seen" value={relativeTime(cluster.lastSeen)} />
      </section>

      {/* Members — primary action surface */}
      <section className="rounded-xl border border-white/10 bg-card p-5">
        <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">
          Indicators · {members.length}
        </div>
        <ul className="mt-3 space-y-2">
          {members.map((i) => {
            const ev = evidence.filter(
              (e) => e.subjectKind === "indicator" && e.subjectId === i.id
            );
            const v = computeVerdict(i, ev, sources);
            return (
              <li key={i.id}>
                <Link
                  href={`/workbench/indicators/${i.id}`}
                  className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-card px-3 py-2 hover:bg-white/[0.04]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-[14px] text-[#D6D8D8] break-all">{i.value}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[12px] text-[#D6D8D8]/70">
                      <span className="capitalize">{i.activityClass.replace(/_/g, " ")}</span>
                      {i.internalObservation && (
                        <>
                          <span className="text-[#D6D8D8]/55">·</span>
                          <span className="inline-flex items-center gap-1 text-[#D6D8D8]/80">
                            <Eye className="h-2.5 w-2.5" />
                            internal
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <ScoreChip {...verdictChipProps(v)} variant="compact" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {cluster.kind === "custom" && cluster.customDimensions && cluster.customDimensions.length > 0 && (
        <section className="rounded-xl border border-sky-400/20 bg-sky-400/[0.04] p-5">
          <div className="text-[12px] uppercase tracking-[0.18em] text-sky-200/80">
            Analyst-defined rule
          </div>
          <p className="mt-1 text-[13px] text-[#D6D8D8]/65">
            {cluster.customRuleName ?? cluster.label} — indicators grouped when all selected
            dimensions match.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cluster.customDimensions.map((d) => (
              <li
                key={d}
                className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[12px] text-[#D6D8D8]/85"
              >
                {dimensionLabel(d)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {cluster.discoverySignals && cluster.discoverySignals.length > 0 && (
        <CollapsibleSection
          label="Why this was surfaced"
          helper="Association engine reasoning — the same signals a data scientist would graph, shown inline."
          countSummary={`${cluster.discoverySignals.length} signal${cluster.discoverySignals.length === 1 ? "" : "s"}`}
          defaultOpen={false}
          className="border-violet-400/20 bg-violet-400/[0.04]"
          labelClassName="text-violet-200/80"
        >
          <ul className="space-y-2">
            {cluster.discoverySignals.map((sig) => (
              <li
                key={sig.kind + sig.label}
                className="flex items-start justify-between gap-3 rounded-md border border-white/[0.06] bg-black/20 px-3 py-2"
              >
                <span className="text-[13px] text-[#D6D8D8]/85">{sig.label}</span>
                <span className="shrink-0 font-mono text-[12px] text-violet-200/80">
                  {Math.round(sig.weight * 100)}%
                </span>
              </li>
            ))}
          </ul>
          {cluster.discoveryPath && cluster.discoveryPath.length > 2 && (
            <p className="mt-3 text-[12px] font-mono text-[#D6D8D8]/55">
              Path: {cluster.discoveryPath.join(" → ")}
            </p>
          )}
        </CollapsibleSection>
      )}

      {cluster.supportingEvidenceIds.length > 0 && (
        <CollapsibleSection
          label="Supporting evidence"
          helper="Claims that established this association — inspectable, not model-inferred."
          countSummary={`${cluster.supportingEvidenceIds.length} claim${cluster.supportingEvidenceIds.length === 1 ? "" : "s"}`}
          defaultOpen={false}
        >
          <ul className="space-y-2">
            {cluster.supportingEvidenceIds.map((eid) => {
              const row = evidence.find((e) => e.id === eid);
              if (!row) return null;
              const subject = indicators.find((i) => i.id === row.subjectId);
              return (
                <li
                  key={eid}
                  className="rounded-md border border-white/[0.08] bg-white/[0.02] px-3 py-2.5 text-[13px]"
                >
                  <div className="font-mono text-[12px] text-[#D6D8D8]/55">{eid}</div>
                  <div className="mt-1 text-[#D6D8D8]/85">{row.claimValue}</div>
                  {subject && (
                    <div className="mt-1 text-[12px] text-[#D6D8D8]/55">
                      on {subject.type} · {subject.value}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </CollapsibleSection>
      )}

      {/* What this cluster is */}
      <section className="rounded-xl border border-white/5 bg-card/40 p-5">
        <h3 className="text-[15px] font-medium text-[#D6D8D8]">What this cluster is</h3>
        <ul className="mt-3 space-y-1.5 text-[14px] text-[#D6D8D8]/75">
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-[#D6D8D8]/65">·</span>
            <span>
              A computed grouping that updates as evidence accumulates. New members join
              automatically when a matching fingerprint or artifact bridge appears.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-[#D6D8D8]/65">·</span>
            <span>
              <span className="font-medium text-[#D6D8D8]">Inspectable association.</span>{" "}
              Infrastructure and artifact clusters cite the evidence rows that linked members.
              Competitors often collapse this into opaque &ldquo;related IOC&rdquo; scores — here
              you can audit the bridge.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-0.5 text-[#D6D8D8]/65">·</span>
            <span>
              <span className="font-medium text-[#D6D8D8]">Not attribution by default.</span>{" "}
              Shared threat-actor tags are surfaced separately and labeled weaker than TLS or
              artifact fingerprints.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-white/10 bg-card p-4">
      <div className="text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70">{label}</div>
      <div
        className={
          "mt-2 font-mono text-[18px] leading-none tabular-nums " +
          (accent ? "text-[#D6D8D8]" : "text-[#D6D8D8]")
        }
      >
        {value}
      </div>
    </div>
  );
}

function CollapsibleSection({
  label,
  helper,
  countSummary,
  defaultOpen = false,
  className,
  labelClassName,
  children,
}: {
  label: string;
  helper?: string;
  countSummary?: string;
  defaultOpen?: boolean;
  className?: string;
  labelClassName?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section
      className={cn(
        "rounded-xl border border-white/10 bg-card overflow-hidden",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-start gap-3 px-5 py-4 text-left hover:bg-white/[0.02]"
        aria-expanded={open}
      >
        <ChevronDown
          className={cn(
            "mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/65 transition-transform",
            !open && "-rotate-90"
          )}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span
              className={cn(
                "text-[12px] uppercase tracking-[0.18em] text-[#D6D8D8]/70",
                labelClassName
              )}
            >
              {label}
            </span>
            {countSummary && (
              <span className="font-mono text-[11px] tabular-nums text-[#D6D8D8]/55">
                {countSummary}
              </span>
            )}
          </div>
          {helper && (
            <p className="mt-1 text-[13px] text-[#D6D8D8]/65">{helper}</p>
          )}
        </div>
      </button>
      {open && (
        <div className="border-t border-white/[0.06] px-5 py-4">{children}</div>
      )}
    </section>
  );
}
