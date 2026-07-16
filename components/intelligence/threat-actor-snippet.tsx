// Threat-actor snippet — inline profile card for a threat group on the
// indicator detail panel. Saves a navigation hop: the analyst sees actor
// motivation + origin + status without leaving the indicator. Click-through
// to the full Intelligence record is still available.
//
// Threat-group profiles are SHARED catalog data (curated like MITRE);
// per-tenant data (which indicators link to this group) lives elsewhere.

import type { ThreatGroup } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { EntityLink } from "@/components/shell/entity-overlay";
import { lookupTechnique } from "@/lib/mitre";
import { ArrowUpRight } from "lucide-react";

const INLINE_TECHNIQUE_LIMIT = 3;

export interface ThreatActorSnippetProps {
  group: ThreatGroup;
}

export function ThreatActorSnippet({ group }: ThreatActorSnippetProps) {
  return (
    <EntityLink
      kind="threat_group"
      id={group.id}
      className="block rounded-md border border-foreground/10 bg-foreground/[0.03] p-3 transition-colors hover:border-foreground/25 hover:bg-foreground/[0.05]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-foreground">{group.canonicalName}</span>
            <Badge
              variant={group.active ? "default" : "outline"}
              className="text-[10px] uppercase tracking-widest"
            >
              {group.active ? "Active" : "Dormant"}
            </Badge>
          </div>
          {group.aliases.length > 0 && (
            <div className="mt-0.5 text-[12px] text-foreground/65">
              aka {group.aliases.slice(0, 3).join(", ")}
              {group.aliases.length > 3 && ` +${group.aliases.length - 3}`}
            </div>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-foreground/70">
            <span className="capitalize">{group.motivation}</span>
            <span className="text-foreground/65">·</span>
            <span>{group.origin}</span>
          </div>
          {(group.attackTechniques?.length ?? 0) > 0 && (
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-[11px] uppercase tracking-widest text-foreground/55">
                Known for
              </span>
              {group.attackTechniques!.slice(0, INLINE_TECHNIQUE_LIMIT).map((id) => {
                const t = lookupTechnique(id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-1.5 py-0.5 text-[11px] text-foreground/85"
                  >
                    <span className="font-mono text-foreground/55">{t.id}</span>
                    <span>{t.name}</span>
                  </span>
                );
              })}
              {(group.attackTechniques!.length ?? 0) > INLINE_TECHNIQUE_LIMIT && (
                <span className="text-[11px] text-foreground/55">
                  +{group.attackTechniques!.length - INLINE_TECHNIQUE_LIMIT} more
                </span>
              )}
            </div>
          )}
        </div>
        <ArrowUpRight className="h-3 w-3 shrink-0 text-foreground/55" />
      </div>
    </EntityLink>
  );
}
