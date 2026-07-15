"use client";

// Infrastructure / behavioral / source clusters (§13.7).
// Materialized groupings of indicators that share a bridging signal — production
// recomputes continuously; the prototype derives them at render time.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore, useSourcesMap } from "@/lib/store";
import { EntityLink } from "@/components/shell/entity-overlay";
import { computeClusters, formatClusterGroupId, type ClusterKind, type ComputedCluster } from "@/lib/clusters";
import { Input } from "@/components/ui/input";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { relativeTime } from "@/lib/utils";
import { CustomClusterBuilder } from "@/components/clusters/custom-cluster-builder";
import { GitBranch, Layers, Network, ScanSearch, Search, SlidersHorizontal, Workflow } from "lucide-react";

const KIND_META: Record<
  ClusterKind,
  { label: string; tagline: string; icon: React.ComponentType<{ className?: string }> }
> = {
  infrastructure: {
    label: "Infrastructure fingerprints",
    tagline: "Shared TLS, cert templates, or WHOIS signals extracted from evidence",
    icon: Network,
  },
  emergent: {
    label: "Discovered associations",
    tagline: "Non-obvious links from mock vendor evidence — graph paths, weak-signal fusion, campaign waves",
    icon: ScanSearch,
  },
  artifact: {
    label: "Artifact bridges",
    tagline: "Transitive links — indicators connected via a shared infrastructure artifact",
    icon: GitBranch,
  },
  custom: {
    label: "Your rules",
    tagline: "Analyst-defined dimension combinations — clusters update as data changes",
    icon: SlidersHorizontal,
  },
  attribution: {
    label: "Attribution overlap",
    tagline: "Same threat-actor tag — corroborate with fingerprints before merging",
    icon: Network,
  },
  behavioral: {
    label: "Behavioral cohorts",
    tagline: "Same activity class observed close in time",
    icon: Workflow,
  },
  source: {
    label: "Source clusters",
    tagline: "Indicators arriving from the same source pipeline",
    icon: Layers,
  },
};

export default function ClustersIndex() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const sources = useSourcesMap();
  const clusters = useMemo(
    () => computeClusters(indicators, evidence, sources, groups, clusterDefinitions),
    [indicators, evidence, sources, groups, clusterDefinitions]
  );

  const [filter, setFilter] = useState<ClusterKind | "all">("all");
  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return clusters.filter((c) => {
      if (filter !== "all" && c.kind !== filter) return false;
      if (!query) return true;
      return (
        c.label.toLowerCase().includes(query) || c.bridge.toLowerCase().includes(query)
      );
    });
  }, [clusters, filter, q]);

  return (
    <div className="space-y-6">
      <header className="max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium tracking-tight text-foreground">
            Indicators that move together
          </h2>
          <TooltipInfo>
            Runs association analysis on the same vendor-shaped evidence your integrations will
            produce (Mandiant, Recorded Future, SIEM telemetry, passive DNS). Surfaces hidden graph
            paths and composite weak signals — inspectable reasoning, not opaque ML. Mock source
            data, production-shaped analysis: discovered associations flag links you would miss in
            a flat IOC list, each with an evidence chain. Seed evidence mirrors Mandiant, RF, SIEM,
            and sandbox claim shapes.
          </TooltipInfo>
        </div>
      </header>

      <CustomClusterBuilder />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[260px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/65" />
          <Input
            placeholder="Filter by label or linking attribute…"
            className="h-10 pl-9 text-[14px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <KindChip
            label={`All · ${clusters.length}`}
            active={filter === "all"}
            onClick={() => setFilter("all")}
          />
          {(Object.keys(KIND_META) as ClusterKind[]).map((k) => {
            const count = clusters.filter((c) => c.kind === k).length;
            return (
              <KindChip
                key={k}
                label={`${KIND_META[k].label} · ${count}`}
                active={filter === k}
                onClick={() => setFilter(k)}
              />
            );
          })}
        </div>
      </div>

      <ul className="space-y-2">
        {filtered.length === 0 && (
          <li className="rounded-xl border border-dashed border-foreground/15 p-8 text-center text-[14px] text-foreground/70">
            No clusters found for this filter.
          </li>
        )}
        {filtered.map((c) => (
          <ClusterRow key={c.id} cluster={c} />
        ))}
      </ul>

    </div>
  );
}

function KindChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "inline-flex items-center rounded-full border px-3 py-1 text-[13px] " +
        (active
          ? "border-foreground/40 bg-foreground/[0.05] text-foreground"
          : "border-foreground/10 text-foreground/70 hover:border-foreground/20")
      }
    >
      {label}
    </button>
  );
}

function ClusterRow({ cluster }: { cluster: ComputedCluster }) {
  const meta = KIND_META[cluster.kind];
  const Icon = meta.icon;
  return (
    <li>
      <EntityLink
        kind="cluster"
        id={cluster.id}
        className="block rounded-xl border border-foreground/10 bg-card p-4 transition-colors hover:border-foreground/20 hover:bg-foreground/[0.03]"
      >
        <div className="flex flex-wrap items-start gap-3">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-foreground/70" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-foreground/65">
                #{formatClusterGroupId(cluster.groupId)}
              </span>
              <span className="text-[15px] font-medium text-foreground">{cluster.label}</span>
              <span className="rounded-full border border-foreground/10 px-1.5 py-0.5 text-[11px] uppercase tracking-widest text-foreground/70">
                {meta.label}
              </span>
            </div>
            <div className="mt-1 text-[13px] text-foreground/70">
              <span className="text-foreground/55">Linked by · </span>
              {cluster.bridge}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-foreground/70">
              <span>
                <span className="font-mono tabular-nums text-foreground/80">
                  {cluster.indicatorIds.length}
                </span>{" "}
                indicator{cluster.indicatorIds.length === 1 ? "" : "s"}
              </span>
              <span className="text-foreground/55">·</span>
              <span>active {relativeTime(cluster.firstSeen)} → {relativeTime(cluster.lastSeen)}</span>
            </div>
          </div>
        </div>
      </EntityLink>
    </li>
  );
}
