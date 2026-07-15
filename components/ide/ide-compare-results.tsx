"use client";

import { SourceResourcesView } from "@/components/enrichment/source-resources-view";
import { MitrePanel } from "@/components/ide/mitre-panel";
import type { ideCompareAction } from "@/lib/ide/actions";

type CompareResult = Awaited<ReturnType<typeof ideCompareAction>>;

export function IdeCompareResults({ result }: { result: CompareResult }) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      {(["left", "right"] as const).map((side) => {
        const pane = result[side];
        return (
          <section key={side} className="space-y-4">
            <div>
              <span className="text-[11px] uppercase tracking-[0.14em] text-foreground/50">
                {side === "left" ? "First" : "Second"}
              </span>
              <h2 className="mt-1 break-all font-mono text-[18px] font-semibold text-foreground">
                {pane.value}
              </h2>
              <p className="mt-2 text-[14px] text-foreground/75">{pane.openContext.summary}</p>
            </div>
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                Source resources
              </h3>
              <div className="mt-3">
                <SourceResourcesView enrichment={pane.enrichment} hideUnavailableSources />
              </div>
            </div>
            <div>
              <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
                MITRE ATT&CK
              </h3>
              <div className="mt-3">
                <MitrePanel
                  techniqueIds={pane.mitreTechniqueIds}
                  activityClass={pane.activityClass}
                  hasEnrichment={Boolean(pane.enrichment)}
                />
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
