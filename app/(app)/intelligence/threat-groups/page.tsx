"use client";
import { useStore } from "@/lib/store";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";

// Threat groups — alias resolution + canonical identity (§3.1).
export default function ThreatGroupsTab() {
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);

  return (
    <div className="space-y-5">
      <p className="text-[13px] text-[#D6D8D8]/65 max-w-2xl">
        Alias resolution: APT29 = Cozy Bear = Midnight Blizzard collapses natively to one canonical
        group with preserved aliases. Each card surfaces associated campaigns and indicators —
        click to drill into context.
      </p>

      <div className="space-y-4">
        {groups.map((g) => {
          const groupCampaigns = campaigns.filter((c) => c.threatGroupId === g.id);
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <div key={g.id} className="rounded-xl border border-white/10 bg-card p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-medium tracking-tight text-[#D6D8D8]">
                  {g.canonicalName}
                </h3>
                <Badge variant={g.active ? "default" : "outline"} className="text-[10px] uppercase tracking-widest">
                  {g.active ? "Active" : "Dormant"}
                </Badge>
                <span className="text-[11px] text-[#D6D8D8]/55">
                  Motivation: {g.motivation} · Origin: {g.origin}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-[#D6D8D8]/55">
                Aliases:
                {g.aliases.map((a) => (
                  <Badge key={a} variant="outline" className="text-[10px]">
                    {a}
                  </Badge>
                ))}
              </div>
              {groupCampaigns.length > 0 && (
                <div className="mt-4">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
                    Campaigns
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {groupCampaigns.map((c) => (
                      <li key={c.id} className="rounded-md border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-[13px] font-medium text-[#D6D8D8]">{c.name}</div>
                        <div className="text-[11px] text-[#D6D8D8]/65">{c.summary}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {groupIndicators.length > 0 && (
                <div className="mt-4">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-[#D6D8D8]/55">
                    Indicators
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {groupIndicators.map((i) => (
                      <Link key={i.id} href={`/workbench/indicators/${i.id}`}>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {i.value.length > 28 ? i.value.slice(0, 26) + "…" : i.value}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
