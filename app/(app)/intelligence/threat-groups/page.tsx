"use client";

// Threat groups — alias-resolved canonical identities (§3.1). The list itself
// stays scannable; the deep read lives on the entity record page. Investigation
// starts here as text + panels, NOT in the graph. The graph is reachable from
// the detail view as a lens — "see this in graph view" — for the analyst who
// needs the spatial picture.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { EntityLink } from "@/components/shell/entity-overlay";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { ChevronRight, Search } from "lucide-react";

export default function ThreatGroupsTab() {
  const groups = useStore((s) => s.threatGroups);
  const campaigns = useStore((s) => s.campaigns);
  const indicators = useStore((s) => s.indicators);

  const [q, setQ] = useState("");
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return groups;
    return groups.filter((g) => {
      if (g.canonicalName.toLowerCase().includes(query)) return true;
      if (g.aliases.some((a) => a.toLowerCase().includes(query))) return true;
      if (g.motivation?.toLowerCase().includes(query)) return true;
      if (g.origin?.toLowerCase().includes(query)) return true;
      return false;
    });
  }, [groups, q]);

  return (
    <div className="space-y-5">
      <header className="space-y-1.5 max-w-2xl">
        <div className="flex items-center gap-2">
          <h2 className="text-[20px] font-medium text-[#D6D8D8]">
            The actors behind the activity
          </h2>
          <TooltipInfo>
            Profiles of the threat actors your indicators are attributed to — aliases, campaigns,
            infrastructure, and what evidence supports the attribution. Aliases collapse to one
            canonical record (APT29 = Cozy Bear = Midnight Blizzard).
          </TooltipInfo>
        </div>
        <p className="text-[13px] text-[#D6D8D8]/70">
          Who&apos;s tied to your indicators. Click an actor to read the full profile.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-[280px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#D6D8D8]/65" />
          <Input
            placeholder="Filter by name, alias, motivation, origin…"
            className="h-10 pl-9 text-[14px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="text-[13px] text-[#D6D8D8]/65">
          <span className="font-mono tabular-nums text-[#D6D8D8]">{filtered.length}</span> of{" "}
          <span className="font-mono tabular-nums text-[#D6D8D8]">{groups.length}</span> actors
        </div>
      </div>

      <ul className="space-y-2">
        {filtered.map((g) => {
          const groupCampaigns = campaigns.filter((c) => c.threatGroupId === g.id);
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <li key={g.id}>
              <EntityLink
                kind="threat_group"
                id={g.id}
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
              </EntityLink>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="rounded-xl border border-white/10 bg-card p-6 text-center text-[14px] text-[#D6D8D8]/70">
            No actors match &quot;{q}&quot;. Try a canonical name, alias, motivation, or origin.
          </li>
        )}
      </ul>
    </div>
  );
}
