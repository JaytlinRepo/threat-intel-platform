"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import { X } from "lucide-react";
import { useAssocPalette } from "@/components/ide/use-assoc-palette";
import { agentRailAwareBackdropStyle } from "@/lib/agent/rail-layout";
import type { AssocGraph, AssocGraphNode } from "@/lib/ide/lookup-association-graph";
import type { IndicatorType } from "@/lib/types";

const LookupAssociationGraph3D = dynamic(
  () =>
    import("@/components/ide/lookup-association-graph-3d").then((m) => m.LookupAssociationGraph3D),
  { ssr: false }
);

/**
 * Full-screen 3D relationship graph. Lookup mode expands peers / pivots;
 * browse mode (enterprise clusters) opens indicator records on click.
 */
export function LookupAssociationGraphModal({
  graph,
  title,
  peerCount,
  onClose,
  onPivot,
  mode = "lookup",
  onNodeActivate,
}: {
  graph: AssocGraph;
  title: string;
  peerCount: number;
  onClose: () => void;
  onPivot?: (value: string, type: IndicatorType) => void;
  mode?: "lookup" | "browse";
  onNodeActivate?: (node: AssocGraphNode) => void;
}) {
  const palette = useAssocPalette();
  const centerNode = graph.nodes.find((n) => n.kind === "center");
  const centerLabel = mode === "browse" ? "Cluster bridge" : "This indicator";
  const legend: Array<{ label: string; color: string }> = [
    ...(centerNode
      ? [
          {
            label: centerLabel,
            color: palette.severity[centerNode.severity ?? "unknown"] ?? palette.severity.unknown,
          },
        ]
      : []),
    { label: "IP", color: palette.type.ip },
    { label: "Domain", color: palette.type.domain },
    { label: "URL", color: palette.type.url },
    { label: "Hash", color: palette.type.hash_sha256 },
  ];

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hint =
    mode === "browse"
      ? "Click an indicator to open it · drag to rotate"
      : "Click a node to expand · right-click to look up · drag to rotate";

  const emptyCopy =
    mode === "browse"
      ? "This cluster needs at least two member indicators to graph."
      : "No passive-DNS or co-occurrence peers in the current vendor data, so there is nothing to graph yet. Refresh enrichment or open the vendor relationship view for more.";

  return (
    <div
      className="fixed bottom-0 left-0 top-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      style={agentRailAwareBackdropStyle()}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Relationship graph for ${title}`}
    >
      <div
        className="relative flex h-full max-h-[calc(100vh-2rem)] w-full max-w-[1400px] flex-col overflow-hidden rounded-xl border border-border bg-background text-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              {mode === "browse" ? "Cluster graph" : "Relationship graph"}
            </p>
            <h2 className="truncate font-mono text-[15px] font-semibold text-foreground">{title}</h2>
          </div>
          <span className="ml-auto shrink-0 text-[12px] text-muted-foreground">
            {peerCount} {mode === "browse" ? "indicators" : `direct ${peerCount === 1 ? "peer" : "peers"}`}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close graph"
            className="shrink-0 rounded-md border border-border p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="relative flex-1 bg-background">
          {peerCount === 0 ? (
            <div className="flex h-full w-full items-center justify-center px-6 text-center text-[13px] text-muted-foreground">
              {emptyCopy}
            </div>
          ) : (
            <LookupAssociationGraph3D
              graph={graph}
              mode={mode}
              onPivot={onPivot}
              onNodeActivate={onNodeActivate}
            />
          )}

          {peerCount > 0 && (
            <>
              <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-x-3 gap-y-1 rounded-md border border-border bg-card/70 px-2.5 py-1.5 backdrop-blur-sm">
                {legend.map((item) => (
                  <span
                    key={item.label}
                    className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                ))}
              </div>
              <p className="pointer-events-none absolute bottom-3 right-3 rounded-md border border-border bg-card/70 px-2.5 py-1.5 text-[11px] text-muted-foreground backdrop-blur-sm">
                {hint}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
