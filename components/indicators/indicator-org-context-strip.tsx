"use client";

import { Building2, Globe, Server } from "lucide-react";
import type { IndicatorOrgContext } from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_ICON = {
  application: Globe,
  server: Server,
  identity: Building2,
  network: Globe,
} as const;

function AssetPill({ match }: { match: IndicatorOrgContext["matchedAssets"][number] }) {
  const Icon = KIND_ICON[match.asset.kind];
  const exposure =
    match.asset.exposure === "internet"
      ? "Internet-facing"
      : match.asset.exposure === "internal"
        ? "Internal"
        : "Partner";

  return (
    <div className="rounded-lg border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-3 py-2">
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/55" />
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-foreground">{match.asset.name}</div>
          <div className="mt-0.5 text-[12px] text-foreground/65">{match.asset.businessService}</div>
          <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] uppercase tracking-widest text-foreground/65">
            <span>{exposure}</span>
            <span>·</span>
            <span
              className={cn(
                match.asset.criticality === "critical" && "text-red-700 dark:text-red-300/90",
                match.asset.criticality === "elevated" && "text-amber-900 dark:text-amber-200/90"
              )}
            >
              {match.asset.criticality}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-foreground/70">{match.matchReason}</p>
        </div>
      </div>
    </div>
  );
}

export function IndicatorOrgContextStrip({ orgContext }: { orgContext: IndicatorOrgContext }) {
  if (orgContext.matchedAssets.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="text-[11px] uppercase tracking-[0.16em] text-foreground/55">
        Your environment · {orgContext.exposureSummary}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {orgContext.matchedAssets.map((match) => (
          <AssetPill key={match.asset.id} match={match} />
        ))}
      </div>
    </div>
  );
}
