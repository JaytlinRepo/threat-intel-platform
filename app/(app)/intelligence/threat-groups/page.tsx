"use client";

// Threat groups — alias-resolved canonical identities (§3.1). The list itself
// stays scannable; the deep read lives on the entity record page. Investigation
// starts here as text + panels, NOT in the graph. The graph is reachable from
// the detail view as a lens — "see this in graph view" — for the analyst who
// needs the spatial picture.

import Link from "next/link";
import { useStore } from "@/lib/store";
import { Badge } from "@/components/ui/badge";
import { ChevronRight } from "lucide-react";

export default function ThreatGroupsTab() {
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);

  return (
    <div className="space-y-5">
      <p className="text-[15px] text-[#D6D8D8]/70 max-w-2xl">
        Alias resolution: APT29 = Cozy Bear = Midnight Blizzard collapses natively to one canonical
        group. Click any group to read the full profile — campaigns, indicators, sources,
        related cases.
      </p>

      <ul className="space-y-2">
        {groups.map((g) => {
          const groupCampaigns = campaigns.filter((c) => c.threatGroupId === g.id);
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <li key={g.id}>
              <Link
                href={`/intelligence/threat-groups/${g.id}`}
                className="block rounded-xl border border-white/10 bg-card p-4 transition-colors hover:border-white/20 hover:bg-white/[0.03]"
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-medium text-[#D6D8D8]">
                        {g.canonicalName}
                      </span>
                      <Badge
                        variant={g.active ? "default" : "outline"}
                        className="text-[11px] uppercase tracking-widest"
                      >
                        {g.active ? "Active" : "Dormant"}
                      </Badge>
                    </div>
                    {g.aliases.length > 0 && (
                      <div className="mt-0.5 text-[13px] text-[#D6D8D8]/70">
                        also known as {g.aliases.join(", ")}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#D6D8D8]/70">
                      <span className="capitalize">{g.motivation}</span>
                      <span className="text-[#D6D8D8]/55">·</span>
                      <span>{g.origin}</span>
                      <span className="text-[#D6D8D8]/55">·</span>
                      <span>
                        <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                          {groupCampaigns.length}
                        </span>{" "}
                        campaign{groupCampaigns.length === 1 ? "" : "s"}
                      </span>
                      <span className="text-[#D6D8D8]/55">·</span>
                      <span>
                        <span className="font-mono tabular-nums text-[#D6D8D8]/80">
                          {groupIndicators.length}
                        </span>{" "}
                        indicator{groupIndicators.length === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-[#D6D8D8]/65" />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
