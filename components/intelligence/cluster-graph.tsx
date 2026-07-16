"use client";

import { useMemo } from "react";
import { IntelligenceGraphCanvas } from "@/components/intelligence/intelligence-graph-canvas";
import { buildClusterGraph, clusterStarPositions } from "@/lib/intelligence-graph";
import type { ComputedCluster } from "@/lib/clusters";
import type { Indicator, ThreatGroup } from "@/lib/types";
import { Network } from "lucide-react";

/** Interactive star graph for one cluster — the bridge at the center, member
 *  indicators around it, each node clickable to open its record. A spatial lens
 *  on the same association the panel lists textually below. */
export function ClusterGraph({
  cluster,
  indicators,
  threatGroup,
}: {
  cluster: ComputedCluster;
  indicators: Indicator[];
  threatGroup?: ThreatGroup;
}) {
  const { nodes, edges } = useMemo(
    () => buildClusterGraph(cluster, indicators, threatGroup),
    [cluster, indicators, threatGroup]
  );
  const memberIds = useMemo(
    () => nodes.filter((n) => n.kind === "indicator").map((n) => n.id),
    [nodes]
  );
  const positions = useMemo(
    () => clusterStarPositions(cluster.id, memberIds, threatGroup?.id),
    [cluster.id, memberIds, threatGroup?.id]
  );

  // A graph needs at least two members to show a relationship worth seeing.
  const memberCount = memberIds.length;
  if (memberCount < 2) return null;

  return (
    <section className="rounded-xl border border-foreground/10 bg-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2">
        <div className="flex items-center gap-2">
          <Network className="h-3.5 w-3.5 text-foreground/70" />
          <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
            How these connect
          </span>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-foreground/70">
          <span className="font-mono tabular-nums text-foreground/80">{memberCount}</span>
          <span>indicators · click any to open it</span>
        </div>
      </div>

      <IntelligenceGraphCanvas
        nodes={nodes}
        edges={edges}
        positions={positions}
        focalId={cluster.id}
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-foreground/10 px-4 py-2 text-[12px] text-foreground/70">
        <LegendDot cls="bg-violet-300">bridge · {cluster.bridge}</LegendDot>
        <LegendDot cls="bg-primary">indicator</LegendDot>
        {threatGroup && <LegendDot cls="bg-amber-300">attributed actor</LegendDot>}
        <span className="text-foreground/55">·</span>
        <span>{cluster.kind === "emergent" ? "dashed = inferred association" : "solid = evidence-cited link"}</span>
      </div>
    </section>
  );
}

function LegendDot({ cls, children }: { cls: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={"h-2 w-2 rounded-full " + cls} />
      {children}
    </span>
  );
}
