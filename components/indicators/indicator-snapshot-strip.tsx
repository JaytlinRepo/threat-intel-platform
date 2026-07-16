"use client";

import { relativeTime } from "@/lib/utils";
import {
  ENVIRONMENT_SEEN_TOOLTIP,
  environmentSeenScopeLabel,
  formatEnvironmentSeenRange,
} from "@/lib/environment-seen-display";
import type { IndicatorEnvironmentSeen } from "@/lib/indicator-observations";

export function IndicatorSnapshotStrip({
  evidenceCount,
  totalObservations,
  environmentSeen,
  environmentScopeHubView = false,
}: {
  evidenceCount: number;
  totalObservations: number;
  environmentSeen?: IndicatorEnvironmentSeen;
  environmentScopeHubView?: boolean;
}) {
  const items: Array<{ label: string; value: string; title?: string; hint?: string }> = [
    {
      label: "Evidence",
      value:
        evidenceCount === 0
          ? "None yet"
          : `${evidenceCount} item${evidenceCount === 1 ? "" : "s"}`,
    },
  ];

  if (totalObservations > 0) {
    items.push({
      label: "Telemetry (60d)",
      value: `${totalObservations} event${totalObservations === 1 ? "" : "s"}`,
    });
  }

  if (environmentSeen?.inEnvironment) {
    const range = formatEnvironmentSeenRange(environmentSeen);
    items.push({
      label: "Your network",
      value: range ?? "Observed",
      title: ENVIRONMENT_SEEN_TOOLTIP,
      hint: environmentSeenScopeLabel(environmentScopeHubView),
    });
  }

  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-lg border border-foreground/10 bg-foreground/[0.02] px-4 py-3">
      {items.map((item) => (
        <div key={item.label} className="min-w-0" title={item.title}>
          <div className="text-[10px] uppercase tracking-widest text-foreground/65">{item.label}</div>
          <div className="mt-0.5 text-[13px] text-foreground/90">{item.value}</div>
          {item.hint && (
            <div className="mt-0.5 text-[11px] text-foreground/65">{item.hint}</div>
          )}
        </div>
      ))}
    </div>
  );
}
