"use client";

import { useState } from "react";
import { useSourcesMap } from "@/lib/store";
import type { EvidenceDisplayGroup } from "@/lib/evidence-display";
import { groupEvidenceForDisplay, groupVulnerabilityEvidenceForDisplay } from "@/lib/evidence-display";
import type { Evidence } from "@/lib/types";
import { EvidenceList } from "@/components/verdict/evidence-list";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function GroupedEvidenceList({
  evidence,
  layout = "compact",
  subjectKind = "indicator",
}: {
  evidence: Evidence[];
  /** expanded = full-height panel for vulnerability / intelligence surfaces */
  layout?: "compact" | "expanded";
  subjectKind?: Evidence["subjectKind"];
}) {
  const sources = useSourcesMap();
  const groups =
    subjectKind === "vulnerability"
      ? groupVulnerabilityEvidenceForDisplay(evidence, sources)
      : groupEvidenceForDisplay(evidence, sources);

  if (groups.length === 0) {
    return <p className="text-[13px] text-foreground/60">No evidence claims recorded.</p>;
  }

  return (
    <div className="space-y-5">
      <p className="text-[12px] leading-relaxed text-foreground/50">
        Immutable, append-only record. The dot shows whether each claim{" "}
        <span className="font-medium text-emerald-600 dark:text-emerald-400">supports</span>,{" "}
        <span className="font-medium text-red-600 dark:text-red-400">disputes</span>, or adds context
        to the assessment. The % on each source is its overall reliability;{" "}
        <span className="font-medium text-foreground/65">confidence</span> is how sure that source is
        of this one claim.
      </p>
      {groups.map((group) => (
        <EvidenceGroup key={group.id} group={group} layout={layout} />
      ))}
    </div>
  );
}

function EvidenceGroup({
  group,
  layout,
}: {
  group: EvidenceDisplayGroup;
  layout: "compact" | "expanded";
}) {
  const [open, setOpen] = useState(!group.collapsed);

  const listScrollClass =
    layout === "expanded"
      ? "min-h-[min(50vh,440px)] max-h-[min(68vh,600px)] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
      : "max-h-56 overflow-y-auto overscroll-contain [scrollbar-width:thin]";

  const panelScrollClass =
    layout === "expanded"
      ? "min-h-[min(48vh,400px)] max-h-[min(62vh,520px)] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
      : "max-h-48 overflow-y-auto overscroll-contain [scrollbar-width:thin]";

  if (!group.collapsed) {
    return (
      <div>
        <div className="mb-2 space-y-1">
          <div className="text-[11px] uppercase tracking-widest text-foreground/55">
            {group.label}
          </div>
          {group.summary && (
            <p className="text-[13px] leading-relaxed text-foreground/60">{group.summary}</p>
          )}
        </div>
        <div
          className={cn(
            "rounded-xl border border-foreground/[0.06] bg-foreground/[0.02]",
            layout === "expanded" ? "p-5" : "p-4"
          )}
        >
          <div className={listScrollClass}>
            <EvidenceList evidence={group.items} relaxed={layout === "expanded"} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-foreground/10 bg-foreground/[0.02]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
      >
        <div className="min-w-0">
          <div className="text-[13px] text-foreground/85">{group.label}</div>
          {group.summary && !open && (
            <p className="mt-0.5 text-[12px] text-foreground/55 line-clamp-1">{group.summary}</p>
          )}
        </div>
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-foreground/65 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>
      {open && (
        <div className={cn("border-t border-foreground/10 px-3 pb-2", panelScrollClass)}>
          <EvidenceList evidence={group.items} relaxed={layout === "expanded"} />
        </div>
      )}
    </div>
  );
}
