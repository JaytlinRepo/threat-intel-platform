"use client";

import {
  Activity,
  AlertTriangle,
  Building2,
  EyeOff,
  ShieldAlert,
  ShieldCheck,
  Target,
} from "lucide-react";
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
      <StatTile label="Critical" value={critical} icon={AlertTriangle} tone="critical" series={trendSeries.critical} />
      <StatTile label="High" value={high} icon={Activity} tone="high" series={trendSeries.high} />
      <StatTile label="Customer KEV" value={knownExploited} icon={ShieldAlert} tone="critical" series={trendSeries.critical} />
      <StatTile label="Internally observed" value={internal} icon={Target} tone="internal" series={trendSeries.internal} />
      <StatTile label="Mass scanners" value={massScanners} icon={EyeOff} tone="scanner" series={trendSeries.scanner} />
      <StatTile label="Low-confidence" value={lowConfidence} icon={ShieldCheck} tone="muted" series={trendSeries.muted} />
      {hubView && participantWorkspaceCount > 0 && (
        <StatTile
          label="Multi-partner signal"
          value={multiPartnerSignals}
          icon={Building2}
          tone="internal"
          series={trendSeries.internal}
        />
      )}
    </div>
  );
}
