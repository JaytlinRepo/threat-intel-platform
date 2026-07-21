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
import { cn, relativeTime } from "@/lib/utils";
import { CustomClusterBuilder } from "@/components/clusters/custom-cluster-builder";
import { useWorkbenchListPage } from "@/components/workbench/use-workbench-list-page";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  APP_FILTER_CHIP,
  APP_FILTER_CHIP_ACTIVE,
  APP_FILTER_CHIP_IDLE,
  APP_SECTION_TITLE,
} from "@/components/dashboard/dashboard-typography";
import {
  ChevronLeft,
  ChevronRight,
  GitBranch,
  Layers,
  Network,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Workflow,
} from "lucide-react";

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

// Default the list to clusters active in the last quarter so it stays bounded
// as the indicator corpus grows over the years; "All" reveals the full history.
const ACTIVE_CLUSTER_WINDOW_DAYS = 90;

export default function ClustersIndex() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const groups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const sources = useSourcesMap();
  const [scope, setScope] = useState<"active" | "all">("active");
  const clusters = useMemo(
    () =>
      computeClusters(
        indicators,
        evidence,
        sources,
        groups,
        clusterDefinitions,
        scope === "active" ? { activeWithinDays: ACTIVE_CLUSTER_WINDOW_DAYS } : {}
      ),
    [indicators, evidence, sources, groups, clusterDefinitions, scope]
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

  // Page the (already scope/kind/search-filtered) list so the DOM stays bounded
  // no matter how many clusters accumulate. Resets to page 1 when the view changes.
  const { pageRows, safePage, totalPages, pageStart, pageEnd, setPage } = useWorkbenchListPage(
    filtered,
    `${scope}|${filter}|${q}`
  );

  return (
    <div className="space-y-3">
      <header className="flex max-w-2xl flex-wrap items-baseline gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className={APP_SECTION_TITLE}>Clusters</h2>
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

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[260px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/65" />
          <Input
            placeholder="Filter by label or linking attribute…"
            className="h-9 pl-9 text-[14px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <SegmentedControl
          aria-label="Cluster time scope"
          value={scope}
          options={[
            { value: "active", label: `Active · ${ACTIVE_CLUSTER_WINDOW_DAYS}d` },
            { value: "all", label: "All time" },
          ]}
          onChange={setScope}
        />
        <div className="flex flex-wrap gap-1.5">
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

      <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
        {filtered.length === 0 && (
          <li className="px-1 py-6 text-center text-[14px] text-foreground/60">
            No clusters found for this filter.
          </li>
        )}
        {pageRows.map((c) => (
          <ClusterRow key={c.id} cluster={c} />
        ))}
      </ul>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] text-foreground/65">
            Showing{" "}
            <span className="font-mono tabular-nums text-foreground">
              {pageStart + 1}–{pageEnd}
            </span>{" "}
            of <span className="font-mono tabular-nums text-foreground">{filtered.length}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(Math.max(1, safePage - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-2.5 py-1.5 text-[13px] text-foreground/80 hover:border-foreground/20 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="font-mono text-[13px] tabular-nums text-foreground/70">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(Math.min(totalPages, safePage + 1))}
              className="inline-flex items-center gap-1 rounded-md border border-foreground/10 px-2.5 py-1.5 text-[13px] text-foreground/80 hover:border-foreground/20 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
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
      type="button"
      onClick={onClick}
      className={cn(APP_FILTER_CHIP, active ? APP_FILTER_CHIP_ACTIVE : APP_FILTER_CHIP_IDLE)}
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
        className="group -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-2.5 transition-colors hover:bg-foreground/[0.03]"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-foreground/60" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-foreground/50">
                #{formatClusterGroupId(cluster.groupId)}
              </span>
              <span className="text-[15px] font-medium text-foreground">{cluster.label}</span>
              <span className="text-[11px] uppercase tracking-widest text-foreground/50">
                {meta.label}
              </span>
            </div>
            <div className="mt-0.5 line-clamp-1 text-[13px] text-foreground/55">
              Linked by {cluster.bridge} · active {relativeTime(cluster.firstSeen)} →{" "}
              {relativeTime(cluster.lastSeen)}
            </div>
          </div>
        </div>
        <div className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[13px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground">
            {cluster.indicatorIds.length}
          </span>
          <span className="text-foreground/55">indicators</span>
        </div>
      </EntityLink>
    </li>
  );
}
