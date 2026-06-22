"use client";

import { useState } from "react";
import { useSourcesMap } from "@/lib/store";
import type { EvidenceDisplayGroup } from "@/lib/evidence-display";
import { groupEvidenceForDisplay } from "@/lib/evidence-display";
import type { Evidence } from "@/lib/types";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function GroupedEvidenceList({ evidence }: { evidence: Evidence[] }) {
  const sources = useSourcesMap();
  const groups = groupEvidenceForDisplay(evidence, sources);

  if (groups.length === 0) {
    return <p className="text-[13px] text-[#D6D8D8]/60">No evidence claims recorded.</p>;
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <EvidenceGroup key={group.id} group={group} />
      ))}
    </div>
  );
}

function EvidenceGroup({ group }: { group: EvidenceDisplayGroup }) {
  const [open, setOpen] = useState(!group.collapsed);

  if (!group.collapsed) {
    return (
      <div>
        <div className="mb-2 text-[11px] uppercase tracking-widest text-[#D6D8D8]/55">
          {group.label}
        </div>
        <div className="max-h-56 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
          <EvidenceList evidence={group.items} />
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-white/10 bg-white/[0.02]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
      >
        <div className="min-w-0">
          <div className="text-[13px] text-[#D6D8D8]/85">{group.label}</div>
          {group.summary && !open && (
            <p className="mt-0.5 text-[12px] text-[#D6D8D8]/55 line-clamp-1">{group.summary}</p>
          )}
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#D6D8D8]/45 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
        {open && (
          <div className="border-t border-white/[0.06] px-3 pb-2 max-h-48 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            <EvidenceList evidence={group.items} />
          </div>
        )}
    </div>
  );
}
