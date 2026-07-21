"use client";

import { useMemo } from "react";
import { useStore, useSourcesMap } from "@/lib/store";
import { computeIndicatorVerdict } from "@/lib/indicator-verdict";
import type { Source, ThreatGroup } from "@/lib/types";

export function useThreatGroupDetailContext(id: string) {
  const group = useStore((s) => s.threatGroups.find((g) => g.id === id));
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);
  const evidence = useStore((s) => s.evidence);
  const sources = useSourcesMap();
  const cases = useStore((s) => s.cases);

  const groupCampaigns = useMemo(
    () => (group ? campaigns.filter((c) => c.threatGroupId === group.id) : []),
    [campaigns, group]
  );

  const groupIndicators = useMemo(
    () => (group ? indicators.filter((i) => i.threatGroupIds.includes(group.id)) : []),
    [indicators, group]
  );

  const contributingSources = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of groupIndicators) {
      for (const ev of evidence) {
        if (ev.subjectKind !== "indicator" || ev.subjectId !== i.id) continue;
        counts.set(ev.sourceId, (counts.get(ev.sourceId) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .map(([sourceId, count]) => ({ source: sources[sourceId], count }))
      .filter((x): x is { source: Source; count: number } => Boolean(x.source))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [groupIndicators, evidence, sources]);

  const relatedCases = useMemo(() => {
    const indicatorIds = new Set(groupIndicators.map((i) => i.id));
    return cases.filter((c) => c.indicatorIds.some((cid) => indicatorIds.has(cid)));
  }, [groupIndicators, cases]);

  const internalHits = useMemo(
    () => groupIndicators.filter((i) => i.internalObservation).length,
    [groupIndicators]
  );

  const rankedIndicators = useMemo(() => {
    return [...groupIndicators]
      .map((i) => {
        const ev = evidence.filter((e) => e.subjectKind === "indicator" && e.subjectId === i.id);
        return { indicator: i, verdict: computeIndicatorVerdict(i, ev, sources) };
      })
      .sort((a, b) => b.verdict.score - a.verdict.score);
  }, [groupIndicators, evidence, sources]);

  return {
    ready: Boolean(group),
    group: group as ThreatGroup | undefined,
    groupCampaigns,
    groupIndicators,
    rankedIndicators,
    contributingSources,
    relatedCases,
    internalHits,
    evidence,
    sources,
  };
}

export type ThreatGroupDetailContext = ReturnType<typeof useThreatGroupDetailContext>;
