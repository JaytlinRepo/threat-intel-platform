// Threat-actor snippet — inline profile card for a threat group on the
// indicator detail panel. Saves a navigation hop: the analyst sees actor
// motivation + origin + status without leaving the indicator. Click-through
// to the full Intelligence record is still available.
//
// Threat-group profiles are SHARED catalog data (curated like MITRE);
// per-tenant data (which indicators link to this group) lives elsewhere.

import Link from "next/link";
import type { ThreatGroup } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { ArrowUpRight } from "lucide-react";

export interface ThreatActorSnippetProps {
  group: ThreatGroup;
}

export function ThreatActorSnippet({ group }: ThreatActorSnippetProps) {
  return (
    <Link
      href={`/intelligence/threat-groups/${group.id}`}
      className="block rounded-md border border-white/10 bg-white/[0.03] p-3 transition-colors hover:border-white/25 hover:bg-white/[0.05]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-[#D6D8D8]">{group.canonicalName}</span>
            <Badge
              variant={group.active ? "default" : "outline"}
              className="text-[10px] uppercase tracking-widest"
            >
              {group.active ? "Active" : "Dormant"}
            </Badge>
          </div>
          {group.aliases.length > 0 && (
            <div className="mt-0.5 text-[12px] text-[#D6D8D8]/65">
              aka {group.aliases.slice(0, 3).join(", ")}
              {group.aliases.length > 3 && ` +${group.aliases.length - 3}`}
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#D6D8D8]/70">
            <span className="capitalize">{group.motivation}</span>
            <span className="text-[#D6D8D8]/45">·</span>
            <span>{group.origin}</span>
          </div>
        </div>
        <ArrowUpRight className="h-3 w-3 shrink-0 text-[#D6D8D8]/55" />
      </div>
    </Link>
  );
}
