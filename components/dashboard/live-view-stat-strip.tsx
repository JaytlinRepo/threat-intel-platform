"use client";

import { StatTile } from "@/components/dashboard";

export function LiveViewStatStrip({
  critical,
  high,
  internal,
  massScanners,
  lowConfidence,
  knownExploited,
  trendSeries,
  hubView,
  participantWorkspaceCount,
  multiPartnerSignals,
}: {
  critical: number;
  high: number;
  internal: number;
  massScanners: number;
  lowConfidence: number;
  knownExploited: number;
  trendSeries: {
    critical: number[];
    high: number[];
    internal: number[];
    scanner: number[];
    muted: number[];
  };
  hubView: boolean;
  participantWorkspaceCount: number;
  multiPartnerSignals: number;
}) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
      <StatTile label="Critical" value={critical} tone="critical" series={trendSeries.critical} />
      <StatTile label="High" value={high} tone="high" series={trendSeries.high} />
      <StatTile label="Customer KEV" value={knownExploited} tone="critical" series={trendSeries.critical} />
      <StatTile label="Internally observed" value={internal} tone="internal" series={trendSeries.internal} />
      <StatTile label="Mass scanners" value={massScanners} tone="scanner" series={trendSeries.scanner} />
      <StatTile label="Low-confidence" value={lowConfidence} tone="muted" series={trendSeries.muted} />
      {hubView && participantWorkspaceCount > 0 && (
        <StatTile
          label="Multi-partner signal"
          value={multiPartnerSignals}
          tone="internal"
          series={trendSeries.internal}
        />
      )}
    </div>
  );
}
