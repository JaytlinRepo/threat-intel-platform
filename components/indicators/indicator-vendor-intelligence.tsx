"use client";

import { useState } from "react";
import type { AbuseIPDBIndicatorContext } from "@/lib/connectors/abuseipdb-types";
import { formatClaimForDisplay } from "@/lib/enrichment/format";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { vendorHasStructuredPanel } from "@/lib/indicator-intel-profile";
import type { VirusTotalIndicatorContext } from "@/lib/enrichment/virustotal-display";
import { AbuseIPDBIndicatorContextSection } from "@/components/indicators/abuseipdb-indicator-context-section";
import { VirusTotalIndicatorContextSection } from "@/components/indicators/virustotal-indicator-context-section";
import {
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Info,
  Loader2,
  MinusCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function IndicatorVendorIntelligence({
  enrichment,
  loading,
  loadError,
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
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Querying configured sources…
      </div>
    );
  }

  if (!enrichment) {
    if (loadError) {
      return (
        <div className="rounded-md border border-dashed border-amber-400/25 bg-amber-500/[0.04] px-3 py-3 text-[13px] text-amber-100/85">
          Couldn&apos;t load vendor context — {loadError}. Try Refresh from sources.
        </div>
      );
    }
    return (
      <p className="text-[13px] text-[#D6D8D8]/55">
        Vendor context loads automatically when you open this indicator.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-[#D6D8D8]/60">
        One section per vendor — structured views replace raw claim dumps where available.
      </p>
      <ul className="space-y-2">
        {enrichment.sources.map((source) => (
          <VendorSection
            key={source.kind}
            source={source}
            virustotalContext={source.kind === "virustotal" ? virustotalContext : null}
            abuseipdbContext={source.kind === "abuseipdb" ? abuseipdbContext : null}
          />
        ))}
      </ul>
      {footer && <p className="text-[11px] text-[#D6D8D8]/45">{footer}</p>}
    </div>
  );
}

function VendorSection({
  source,
  virustotalContext,
  abuseipdbContext,
}: {
  source: EnrichmentResult["sources"][number];
  virustotalContext?: VirusTotalIndicatorContext | null;
  abuseipdbContext?: AbuseIPDBIndicatorContext | null;
}) {
  const [open, setOpen] = useState(source.status === "success");
  const structured =
    (source.kind === "virustotal" && virustotalContext) ||
    (source.kind === "abuseipdb" && abuseipdbContext);
  const showClaims = !vendorHasStructuredPanel(source.kind) || !structured;

  return (
    <li className="rounded-md border border-white/[0.08] bg-white/[0.02]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
      >
        <StatusIcon status={source.status} />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-medium text-[#D6D8D8]">{source.displayName}</div>
          <div className="text-[11px] text-[#D6D8D8]/50">{source.vendor}</div>
        </div>
        {source.status === "success" && showClaims && source.claims.length > 0 && (
          <span className="text-[11px] text-[#D6D8D8]/45">
            {source.claims.length} claim{source.claims.length === 1 ? "" : "s"}
          </span>
        )}
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-[#D6D8D8]/45 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div className="border-t border-white/[0.06] px-3 pb-3 pt-2 space-y-3">
          {source.kind === "virustotal" && virustotalContext && (
            <VirusTotalIndicatorContextSection context={virustotalContext} variant="compact" />
          )}
          {source.kind === "abuseipdb" && abuseipdbContext && (
            <AbuseIPDBIndicatorContextSection context={abuseipdbContext} variant="compact" />
          )}

          {showClaims &&
            source.status === "success" &&
            source.claims.map((claim) => {
              const row = formatClaimForDisplay(claim, {
                kind: source.kind,
                displayName: source.displayName,
                vendor: source.vendor,
              });
              return (
                <div
                  key={claim.externalId}
                  className="rounded border border-white/[0.06] bg-black/20 px-2.5 py-2 text-[13px] text-[#D6D8D8]/85"
                >
                  {row.summary}
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[#D6D8D8]/50">
                    <span className="uppercase tracking-widest">{row.claimTypeLabel}</span>
                    <span>· signal: {row.signal}</span>
                    <span>· {row.confidencePct}%</span>
                  </div>
                </div>
              );
            })}

          {source.message && (
            <p
              className={cn(
                "text-[12px] leading-relaxed",
                source.status === "error" ? "text-red-200/80" : "text-[#D6D8D8]/55"
              )}
            >
              {source.message}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function StatusIcon({ status }: { status: EnrichmentResult["sources"][0]["status"] }) {
  switch (status) {
    case "success":
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400/90" />;
    case "error":
      return <CircleAlert className="h-4 w-4 shrink-0 text-red-300/90" />;
    case "skipped":
      return <MinusCircle className="h-4 w-4 shrink-0 text-amber-300/80" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-[#D6D8D8]/45" />;
  }
}
