"use client";

import {
  getParticipantWorkspaces,
  isMultiPartnerSignal,
  type PartnerObservationRollup,
} from "@/lib/consortium-hub";
import { cn } from "@/lib/utils";
import { Building2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function PartnerObservationBadge({
  rollup,
  compact,
}: {
  rollup: PartnerObservationRollup;
  compact?: boolean;
}) {
  if (rollup.totalPartners === 0) return null;

  const label =
    rollup.observedCount === 0
      ? `0/${rollup.totalPartners} partners`
      : rollup.observedCount === 1
        ? `1 partner`
        : `${rollup.observedCount}/${rollup.totalPartners} partners`;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] uppercase tracking-widest",
            isMultiPartnerSignal(rollup)
              ? "border-[hsl(var(--brand-cyan))]/35 bg-[hsl(var(--brand-cyan))]/10 text-[hsl(var(--brand-cyan))]"
              : "border-foreground/15 bg-foreground/[0.03] text-foreground/75"
          )}
        >
          <Building2 className="h-3 w-3" />
          {compact ? rollup.observedCount : label}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-[280px]">
        <div className="space-y-1.5 text-[12px]">
          <div className="font-medium text-foreground">Partner observations</div>
          {rollup.breakdown.map((row) => (
            <div key={row.workspaceId} className="flex justify-between gap-4 text-foreground/80">
              <span>{row.workspaceName}</span>
              <span className="font-mono tabular-nums">
                {row.observed ? `${row.encounterCount} encounters` : "not seen"}
              </span>
            </div>
          ))}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}
