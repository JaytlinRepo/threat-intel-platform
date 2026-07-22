"use client";

import { useState } from "react";
import { formatClaimForDisplay } from "@/lib/enrichment/format";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import {
  buildVendorDisplayPanels,
  displayableClaimsForVendorUi,
  type VendorDisplayPanel,
} from "@/lib/enrichment/vendor-display";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import { AbuseIPDBIndicatorContextSection } from "@/components/indicators/abuseipdb-indicator-context-section";
import { VirusTotalIndicatorContextSection } from "@/components/indicators/virustotal-indicator-context-section";
import { CheckCircle2, ChevronDown, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function IndicatorVendorIntelligence({
  enrichment,
  loading,
  virustotalContext,
  abuseipdbContext,
  footer,
}: {
  enrichment: EnrichmentResult | null;
  loading?: boolean;
  loadError?: string | null;
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
  footer?: string;
}) {
  const panels = buildVendorDisplayPanels({
    enrichment,
    virustotalContext,
    abuseipdbContext,
  });

  if (loading && panels.length === 0) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-foreground/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Querying configured sources…
      </div>
    );
  }

  if (panels.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {panels.map((panel) => (
          <VendorPanel key={panelKey(panel)} panel={panel} />
        ))}
      </ul>
      {footer && <p className="text-[11px] text-foreground/65">{footer}</p>}
    </div>
  );
}

function panelKey(panel: VendorDisplayPanel): string {
  if (panel.type === "virustotal") return "virustotal";
  if (panel.type === "abuseipdb") return "abuseipdb";
  return panel.source.kind;
}

function VendorPanel({ panel }: { panel: VendorDisplayPanel }) {
  const [open, setOpen] = useState(true);

  if (panel.type === "virustotal") {
    return (
      <li className="rounded-md border border-foreground/10 bg-card/60">
        <VendorPanelHeader
          displayName="VirusTotal"
          vendor="Google"
          open={open}
          onToggle={() => setOpen((v) => !v)}
        />
        {open && (
          <div className="max-h-56 overflow-y-auto overscroll-contain border-t border-foreground/10 px-3 pb-3 pt-2 [scrollbar-width:thin]">
            <VirusTotalIndicatorContextSection context={panel.context} variant="compact" />
          </div>
        )}
      </li>
    );
  }

  if (panel.type === "abuseipdb") {
    return (
      <li className="rounded-md border border-foreground/10 bg-card/60">
        <VendorPanelHeader
          displayName="AbuseIPDB"
          vendor="AbuseIPDB"
          open={open}
          onToggle={() => setOpen((v) => !v)}
        />
        {open && (
          <div className="max-h-56 overflow-y-auto overscroll-contain border-t border-foreground/10 px-3 pb-3 pt-2 [scrollbar-width:thin]">
            <AbuseIPDBIndicatorContextSection context={panel.context} variant="compact" />
          </div>
        )}
      </li>
    );
  }

  const { source } = panel;
  const claims = displayableClaimsForVendorUi(source.claims);
  return (
    <li className="rounded-md border border-foreground/10 bg-card/60">
      <VendorPanelHeader
        displayName={source.displayName}
        vendor={source.vendor}
        claimCount={claims.length}
        open={open}
        onToggle={() => setOpen((v) => !v)}
      />
      {open && (
        <div className="max-h-48 space-y-2 overflow-y-auto overscroll-contain border-t border-foreground/10 px-3 pb-3 pt-2 [scrollbar-width:thin]">
          {claims.map((claim) => {
            const row = formatClaimForDisplay(claim, {
              kind: source.kind,
              displayName: source.displayName,
              vendor: source.vendor,
            });
            return (
              <div
                key={claim.externalId}
                className="rounded-md border border-foreground/10 bg-foreground/[0.03] px-2.5 py-2 text-[13px] text-foreground/85"
              >
                {row.summary}
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-foreground/65">
                  <span className="uppercase tracking-widest">{row.claimTypeLabel}</span>
                  <span className="text-foreground/55">·</span>
                  <span>signal: {row.signal}</span>
                  <span className="text-foreground/55">·</span>
                  <span>{row.confidencePct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </li>
  );
}

function VendorPanelHeader({
  displayName,
  vendor,
  claimCount,
  open,
  onToggle,
}: {
  displayName: string;
  vendor: string;
  claimCount?: number;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
    >
      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400/90" />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium text-foreground">{displayName}</div>
        <div className="text-[11px] text-foreground/65">{vendor}</div>
      </div>
      {claimCount != null && claimCount > 0 && (
        <span className="text-[11px] text-foreground/65">
          {claimCount} claim{claimCount === 1 ? "" : "s"}
        </span>
      )}
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 text-foreground/65 transition-transform",
          open && "rotate-180"
        )}
      />
    </button>
  );
}
