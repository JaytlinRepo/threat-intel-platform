"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { LookupAssociationGraphModal } from "@/components/ide/lookup-association-graph-modal";
import { useAssocPalette } from "@/components/ide/use-assoc-palette";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import {
  MAX_CLUSTER_ASSOC_MEMBERS,
  buildClusterAssocGraph,
} from "@/lib/intelligence/cluster-assoc-graph";
import type { ComputedCluster } from "@/lib/clusters";
import type { Indicator, ThreatGroup } from "@/lib/types";
import { Network } from "lucide-react";

const LookupAssociationGraph3D = dynamic(
  () =>
    import("@/components/ide/lookup-association-graph-3d").then((m) => m.LookupAssociationGraph3D),
  { ssr: false }
);

/**
 * Enterprise cluster spatial lens — same 3D atom design as Lookup associations.
 * Preview auto-rotates; click opens the full graph. Node click opens the indicator.
 */
export function ClusterGraph({
  cluster,
  indicators,
  threatGroup: _threatGroup,
}: {
  cluster: ComputedCluster;
  indicators: Indicator[];
  threatGroup?: ThreatGroup;
}) {
  const { open } = useEntityOverlay();
  const palette = useAssocPalette();
  const [modalOpen, setModalOpen] = useState(false);

  const graph = useMemo(
    () => buildClusterAssocGraph(cluster, indicators),
    [cluster, indicators]
  );

  const memberCount = cluster.indicatorIds.length;
  const peerCount = graph.nodes.filter((node) => node.kind === "peer").length;
  if (peerCount < 2) return null;

  const truncated = memberCount > MAX_CLUSTER_ASSOC_MEMBERS;

  function activateNode(entityId: string | undefined) {
    if (!entityId) return;
    open("indicator", entityId);
  }

  return (
    <>
      <section className="overflow-hidden rounded-xl border border-foreground/[0.08] bg-gradient-to-b from-foreground/[0.03] to-transparent">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-foreground/10 px-4 py-2">
          <div className="flex items-center gap-2">
            <Network className="h-3.5 w-3.5 text-foreground/70" />
            <span className="text-[12px] uppercase tracking-[0.18em] text-foreground/70">
              How these connect
            </span>
          </div>
          <div className="flex items-center gap-2 text-[12px] text-foreground/70">
            <span className="font-mono tabular-nums text-foreground/80">{memberCount}</span>
            <span>
              indicators
              {truncated ? ` · showing ${peerCount}` : ""}
              {" · click to expand"}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          aria-label={`Open 3D cluster graph — ${peerCount} indicators`}
          className="group block w-full cursor-pointer"
        >
          <div className="pointer-events-none h-[240px] w-full bg-gradient-to-b from-foreground/[0.02] to-transparent">
            <LookupAssociationGraph3D
              graph={graph}
              mode="browse"
              preview
              onPreviewClick={() => setModalOpen(true)}
            />
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-foreground/10 px-4 py-2 text-[12px] text-foreground/70">
          <LegendDot color={palette.severity.unknown}>bridge · {cluster.bridge}</LegendDot>
          <LegendDot color={palette.type.ip}>IP</LegendDot>
          <LegendDot color={palette.type.domain}>domain</LegendDot>
          <LegendDot color={palette.type.url}>URL</LegendDot>
          <LegendDot color={palette.type.hash_sha256}>hash</LegendDot>
          <span className="text-foreground/55">·</span>
          <span>
            {cluster.kind === "emergent"
              ? "inferred association"
              : "evidence-cited link"}
          </span>
        </div>
      </section>

      {modalOpen ? (
        <LookupAssociationGraphModal
          graph={graph}
          title={cluster.label}
          peerCount={peerCount}
          mode="browse"
          onClose={() => setModalOpen(false)}
          onNodeActivate={(node) => {
            if (node.kind === "center") return;
            setModalOpen(false);
            activateNode(node.entityId);
          }}
        />
      ) : null}
    </>
  );
}

function LegendDot({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {children}
    </span>
  );
}
