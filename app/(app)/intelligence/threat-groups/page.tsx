"use client";

// Threat groups — alias-resolved canonical identities (§3.1). The list itself
// stays scannable; the deep read lives on the entity record page. Investigation
// starts here as text + panels, NOT in the graph. The graph is reachable from
// the detail view as a lens — "see this in graph view" — for the analyst who
// needs the spatial picture.

import { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import { EntityLink } from "@/components/shell/entity-overlay";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { APP_SECTION_TITLE } from "@/components/dashboard/dashboard-typography";
import { ChevronRight, Search } from "lucide-react";

export default function ThreatGroupsTab() {
  const groups = useStore((s) => s.threatGroups);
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
    <div className="space-y-3">
      <header className="flex max-w-2xl flex-wrap items-baseline gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <h2 className={APP_SECTION_TITLE}>Threat actors</h2>
          <TooltipInfo>
            Profiles of the threat actors your indicators are attributed to — aliases, campaigns,
            infrastructure, and what evidence supports the attribution. Aliases collapse to one
            canonical record (APT29 = Cozy Bear = Midnight Blizzard). Who&apos;s tied to your
            indicators — click an actor to read the full profile.
          </TooltipInfo>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative min-w-[280px] max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground/65" />
          <Input
            placeholder="Filter by name, alias, motivation, origin…"
            className="h-9 pl-9 text-[14px]"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="text-[13px] text-foreground/65">
          <span className="font-mono tabular-nums text-foreground">{filtered.length}</span> of{" "}
          <span className="font-mono tabular-nums text-foreground">{groups.length}</span> actors
        </div>
      </div>

      <ul className="divide-y divide-foreground/[0.06] border-t border-foreground/[0.06]">
        {filtered.map((g) => {
          const groupIndicators = indicators.filter((i) => i.threatGroupIds.includes(g.id));
          return (
            <li key={g.id}>
              <EntityLink
                kind="threat_group"
                id={g.id}
                className="group -mx-2 flex items-start justify-between gap-4 rounded-md px-2 py-2.5 transition-colors hover:bg-foreground/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[15px] font-medium text-foreground">
                      {g.canonicalName}
                    </span>
                    <span
                      className={cn(
                        "text-[11px] uppercase tracking-widest",
                        g.active ? "text-emerald-300/85" : "text-foreground/45"
                      )}
                    >
                      {g.active ? "Active" : "Dormant"}
                    </span>
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[13px] text-foreground/55">
                    <span className="capitalize">{g.motivation}</span> · {g.origin}
                    {g.aliases.length > 0 ? ` · aka ${g.aliases.join(", ")}` : ""}
                  </div>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1.5 pt-0.5 text-[13px] text-foreground/70">
                  <span className="font-mono tabular-nums text-foreground">
                    {groupIndicators.length}
                  </span>
                  <span className="text-foreground/55">indicators</span>
                  <ChevronRight className="h-3.5 w-3.5 text-foreground/35 group-hover:text-foreground/70" />
                </div>
              </EntityLink>
            </li>
          );
        })}
        {filtered.length === 0 && (
          <li className="px-1 py-6 text-center text-[14px] text-foreground/60">
            No actors match &quot;{q}&quot;. Try a canonical name, alias, motivation, or origin.
          </li>
        )}
      </ul>
    </div>
  );
}
