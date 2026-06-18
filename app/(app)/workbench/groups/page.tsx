"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ClusterDetailPanel } from "@/components/intelligence/cluster-detail-panel";
import { useWorkbenchListQuery } from "@/components/workbench/workbench-query-context";
import { filterClusters } from "@/lib/workbench-entity-search";
import { useEntitySearchInterpretation } from "@/lib/use-entity-search-interpretation";
import { useStore, useSourcesMap } from "@/lib/store";
import {
  CLUSTER_KIND_LABEL,
  computeClusters,
  formatClusterGroupId,
  type ClusterKind,
  type ComputedCluster,
} from "@/lib/clusters";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { relativeTime, cn } from "@/lib/utils";
import {
  ChevronRight,
  Eye,
  GitBranch,
  Layers,
  Network,
  SlidersHorizontal,
  Sparkles,
  Workflow,
} from "lucide-react";

const KIND_ICON: Record<ClusterKind, React.ComponentType<{ className?: string }>> = {
  infrastructure: Network,
  emergent: Sparkles,
  artifact: GitBranch,
  custom: SlidersHorizontal,
  attribution: Network,
  behavioral: Workflow,
  source: Layers,
};

export default function WorkbenchGroupsPage() {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const threatGroups = useStore((s) => s.threatGroups);
  const clusterDefinitions = useStore((s) => s.clusterDefinitions);
  const sources = useSourcesMap();
  const listQuery = useWorkbenchListQuery();
  const { query: parsedQuery } = useEntitySearchInterpretation(listQuery, "/workbench/groups");
  const router = useRouter();
  const params = useSearchParams();
  const selectedId = params.get("selected") ?? undefined;

  const clusters = useMemo(
    () => computeClusters(indicators, evidence, sources, threatGroups, clusterDefinitions),
    [indicators, evidence, sources, threatGroups, clusterDefinitions]
  );

  const filtered = useMemo(
    () => filterClusters(clusters, indicators, threatGroups, parsedQuery),
    [clusters, indicators, threatGroups, parsedQuery]
  );

  const selected = clusters.find((c) => c.id === selectedId);

  function select(id: string | undefined) {
    const sp = new URLSearchParams(params.toString());
    if (id) sp.set("selected", id);
    else sp.delete("selected");
    router.replace(`/workbench/groups${sp.toString() ? `?${sp.toString()}` : ""}`, {
      scroll: false,
    });
  }

  return (
    <div
      className={cn(
        "grid gap-6",
        selected ? "grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]" : "grid-cols-1"
      )}
    >
      <div className="space-y-5 min-w-0">
        <header className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2">
            <h2 className="text-[20px] font-medium text-[#D6D8D8]">Groups</h2>
            <TooltipInfo>
              Evidence-backed indicator groups computed from your inventory — each gets a stable
              numeric group ID. Membership comes from shared bridges (TLS fingerprints, source
              pipelines, analyst rules, discovered associations), not a separate seed layer.
            </TooltipInfo>
          </div>
          <p className="text-[13px] text-[#D6D8D8]/70">
            <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span> of{" "}
            <span className="font-mono tabular-nums text-[#D6D8D8]">{clusters.length}</span> groups
            {listQuery && (
              <span className="text-[#D6D8D8]/65"> matching &ldquo;{listQuery}&rdquo;</span>
            )}
          </p>
        </header>

        <ul className="space-y-2">
          {filtered.map((c) => (
            <ClusterGroupRow
              key={c.id}
              cluster={c}
              selected={selectedId === c.id}
              onSelect={() => select(selectedId === c.id ? undefined : c.id)}
            />
          ))}
          {filtered.length === 0 && (
            <li className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
              {listQuery
                ? `No groups match "${listQuery}". Try the search bar above.`
                : indicators.length < 2
                  ? "Groups appear when two or more indicators share an evidence-backed bridge."
                  : "No groups match your filter."}
            </li>
          )}
        </ul>
      </div>

      {selected && (
        <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start rounded-xl border border-white/10 bg-card p-4 md:p-5 max-h-[calc(100vh-12rem)] overflow-y-auto">
          <ClusterDetailPanel id={selected.id} />
        </aside>
      )}
    </div>
  );
}

function ClusterGroupRow({
  cluster,
  selected,
  onSelect,
}: {
  cluster: ComputedCluster;
  selected: boolean;
  onSelect: () => void;
}) {
  const Icon = KIND_ICON[cluster.kind];
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "w-full text-left rounded-xl border bg-card p-4 transition-colors",
          selected
            ? "border-[#D6D8D8] ring-1 ring-[#D6D8D8]/10"
            : "border-white/10 hover:border-white/20 hover:bg-white/[0.03]"
        )}
      >
        <div className="flex flex-wrap items-start gap-3">
          <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#D6D8D8]/70" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[12px] text-[#D6D8D8]/65">
                #{formatClusterGroupId(cluster.groupId)}
              </span>
              <span className="text-[15px] font-medium text-[#D6D8D8]">{cluster.label}</span>
              <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[#D6D8D8]/70">
                {CLUSTER_KIND_LABEL[cluster.kind]}
              </span>
              {cluster.hasInternal && (
                <span className="rounded-full border border-[#D6D8D8]/40 bg-[#D6D8D8]/10 px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-[#D6D8D8]">
                  <Eye className="mr-1 inline h-2.5 w-2.5" />
                  Internal hit
                </span>
              )}
            </div>
            <div className="mt-1 text-[13px] text-[#D6D8D8]/70">
              <span className="text-[#D6D8D8]/55">Linked by · </span>
              {cluster.bridge}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#D6D8D8]/70">
              <span>
                <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                  {cluster.indicatorIds.length}
                </span>{" "}
                indicator{cluster.indicatorIds.length === 1 ? "" : "s"}
              </span>
              <span className="text-[#D6D8D8]/55">·</span>
              <span>
                active {relativeTime(cluster.firstSeen)} → {relativeTime(cluster.lastSeen)}
              </span>
            </div>
          </div>
          <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/65" />
        </div>
      </button>
    </li>
  );
}
