"use client";
import { useStore } from "@/lib/store";
import { RelationshipLine } from "@/components/design-system";
import { GitBranch } from "lucide-react";

// Graph — placeholder for the eventual force-directed exploration view (per
// ui-vocabulary.md, will be built with Cytoscape.js). For now, render a static
// star: pick the most-referenced threat group and show its relationships using
// the RelationshipLine `graph-edge` primitive's SVG-native sibling: `stacked`
// is the most graph-like representation we can produce without the layout engine.

export default function GraphTab() {
  const groups = useStore((s) => s.threatGroups);
  const indicators = useStore((s) => s.indicators);
  const campaigns = useStore((s) => s.campaigns);

  // Pick the group with the most associated indicators as the focal point.
  const focal = groups
    .map((g) => ({ g, count: indicators.filter((i) => i.threatGroupIds.includes(g.id)).length }))
    .sort((a, b) => b.count - a.count)[0]?.g;

  if (!focal) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center">
        <div className="text-[14px] font-medium text-[#D6D8D8]">No graph data yet.</div>
        <p className="mx-auto mt-2 max-w-md text-[12px] text-[#D6D8D8]/55">
          The Graph view needs threat groups + relationships to render. Build out the intel surface
          first.
        </p>
      </div>
    );
  }

  const focalIndicators = indicators.filter((i) => i.threatGroupIds.includes(focal.id));
  const focalCampaigns = campaigns.filter((c) => c.threatGroupId === focal.id);

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-dashed border-white/15 bg-amber-50/40 px-4 py-3 text-[12px] text-[#D6D8D8]/80">
        <span className="font-semibold text-[#D6D8D8]">Preview · static.</span>{" "}
        The full force-directed view ships with the Cytoscape.js graph engine. This static star is
        a representational stand-in.
      </div>

      <div className="rounded-xl border border-white/10 bg-card p-8">
        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
          <GitBranch className="h-3 w-3" />
          Focal threat group
        </div>
        <h2 className="mt-2 text-[20px] font-medium tracking-tight text-[#D6D8D8]">
          {focal.canonicalName}
        </h2>
        <div className="text-[12px] text-[#D6D8D8]/55">
          {focal.aliases.join(" · ")} · {focal.motivation} · {focal.origin}
        </div>

        <div className="mt-6 space-y-2">
          {focalCampaigns.map((c) => (
            <RelationshipLine
              key={c.id}
              variant="stacked"
              source={{ label: focal.canonicalName, kind: "threat_group" }}
              target={{ label: c.name, kind: "campaign" }}
              kind="part_of_campaign"
              confidence={0.95}
            />
          ))}
          {focalIndicators.map((i) => (
            <RelationshipLine
              key={i.id}
              variant="stacked"
              source={{ label: focal.canonicalName, kind: "threat_group" }}
              target={{
                label: i.value,
                kind: "indicator",
                href: `/workbench/indicators/${i.id}`,
              }}
              kind="attributed_to"
              confidence={0.85}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
