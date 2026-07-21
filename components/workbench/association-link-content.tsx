"use client";

import { useMemo } from "react";
import { GitBranch } from "lucide-react";
import type { AssociationAlert } from "@/lib/association-alerts";
import { alertNoveltyLabel } from "@/lib/association-alerts";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import { verdictChipProps } from "@/lib/scoring";
import { ScoreChip } from "@/components/design-system";
import { Badge } from "@/components/ui/badge";
import { useEntityOverlay } from "@/components/shell/entity-overlay";
import { useStore, useSourcesMap } from "@/lib/store";
import { relativeTime } from "@/lib/utils";
import type { Indicator } from "@/lib/types";

export function AssociationLinkContent({ alert }: { alert: AssociationAlert }) {
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const { openIndicator } = useEntityOverlay();

  const linked = useMemo(() => {
    const byId = new Map(indicators.map((i) => [i.id, i]));
    return alert.indicatorIds
      .map((id) => byId.get(id))
      .filter((i): i is Indicator => Boolean(i));
  }, [alert.indicatorIds, indicators]);

  return (
    <div>
      <header className="border-b border-foreground/10 px-5 py-4">
        <div className="flex items-start gap-2">
          <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-foreground/65" />
          <div className="min-w-0">
            <h2 className="text-[16px] font-medium text-foreground">{alert.headline}</h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-foreground/75">{alert.bridge}</p>
            <p className="mt-2 text-[12px] text-foreground/55">
              {alertNoveltyLabel(alert.novelty)} · {linked.length} indicators · Score{" "}
              {Math.round(alert.discoveryScore * 100)}%
            </p>
          </div>
        </div>
      </header>

      {linked.length === 0 ? (
        <p className="px-5 py-4 text-[14px] text-foreground/65">
          Indicators no longer in inventory.
        </p>
      ) : (
        <ul className="divide-y divide-foreground/[0.06]">
          {linked.map((indicator) => {
            const ev = evidence.filter((e) => e.subjectId === indicator.id);
            const verdict = computeIndicatorVerdict(indicator, ev, sources);

            return (
              <li key={indicator.id}>
                <button
                  type="button"
                  onClick={() => openIndicator(indicator.id)}
                  className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-foreground/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[15px] font-medium text-foreground truncate">
                        {indicator.value}
                      </span>
                      <Badge variant="outline" className="text-[11px] uppercase tracking-widest">
                        {indicator.type}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[13px] text-foreground/65">
                      {relativeTime(indicator.createdAt)} · {ev.length} evidence ·{" "}
                      <span className="capitalize">{indicator.activityClass.replace(/_/g, " ")}</span>
                    </p>
                  </div>
                  <ScoreChip {...verdictChipProps(verdict)} variant="compact" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
