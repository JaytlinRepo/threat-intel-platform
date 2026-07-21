"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { LookupAssociationGraphModal } from "@/components/ide/lookup-association-graph-modal";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { buildLookupAssociationGraph } from "@/lib/ide/lookup-association-graph";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { Bucket, IndicatorType } from "@/lib/types";
import { cn } from "@/lib/utils";

const LookupAssociationGraph3D = dynamic(
  () =>
    import("@/components/ide/lookup-association-graph-3d").then((m) => m.LookupAssociationGraph3D),
  { ssr: false }
);

/**
 * A compact, auto-rotating relationship-graph thumbnail that sits under the score
 * card. It only appears when the indicator actually has peers; clicking anywhere
 * opens the full-screen 3D graph.
 */
export function LookupGraphMiniCard({
  enrichment,
  severity = null,
  className,
}: {
  enrichment: EnrichmentResult;
  severity?: Bucket | null;
  className?: string;
}) {
  const ctx = useIdeLookup();
  const [open, setOpen] = useState(false);

  const graph = useMemo(
    () =>
      buildLookupAssociationGraph({
        value: enrichment.indicatorValue,
        indicatorType: enrichment.indicatorType as IndicatorType,
        severity,
        enrichment,
      }),
    [enrichment, severity]
  );

  const peerCount = graph.nodes.length - 1;
  if (peerCount === 0) return null;

  const pivot = (value: string) => {
    if (ctx) void ctx.runLookup(value);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open relationship graph — ${peerCount} related ${
          peerCount === 1 ? "indicator" : "indicators"
        }`}
        className={cn("group block w-full cursor-pointer", className)}
      >
        {/* Bare graph — pointer-events pass through so a click anywhere opens the full view. */}
        <div className="pointer-events-none h-[190px] w-full">
          <LookupAssociationGraph3D
            graph={graph}
            onPivot={pivot}
            preview
            onPreviewClick={() => setOpen(true)}
          />
        </div>
      </button>
      {open && (
        <LookupAssociationGraphModal
          graph={graph}
          title={enrichment.indicatorValue}
          peerCount={peerCount}
          onClose={() => setOpen(false)}
          onPivot={(value) => {
            setOpen(false);
            pivot(value);
          }}
        />
      )}
    </>
  );
}
