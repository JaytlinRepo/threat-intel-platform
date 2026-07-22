"use client";

import type { EnrichmentResult } from "@/lib/enrichment/types";
import { formatClaimForDisplay } from "@/lib/enrichment/format";
import {
  displayableClaimsForVendorUi,
  filterEnrichmentSourcesForResourceList,
} from "@/lib/enrichment/vendor-display";
import { userFacingError } from "@/lib/user-facing-errors";
import { IndicatorTagChip } from "@/components/indicators/indicator-tag-chip";
import { TooltipInfo } from "@/components/ui/tooltip-info";
import { CheckCircle2, CircleAlert, Info, Loader2, MinusCircle } from "lucide-react";

export function SourceResourcesView({
  enrichment,
  loading,
  footer,
  unfilledClaims,
  loadError,
  hideUnavailableSources = true,
}: {
  enrichment: EnrichmentResult | null;
  loading?: boolean;
  footer?: string;
  unfilledClaims?: string[];
  loadError?: string | null;
  /** When true (default), drop skipped / empty / absence-only vendors. */
  hideUnavailableSources?: boolean;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-[13px] text-foreground/70">
        <Loader2 className="h-4 w-4 animate-spin" />
        Querying configured sources…
        <TooltipInfo>
          We pull what each vendor returns — you decide what it means.
        </TooltipInfo>
      </div>
    );
  }

  if (!enrichment) {
    if (loadError) {
      const friendlyError = userFacingError(loadError, "enrichment");
      return (
        <div className="rounded-md border border-dashed border-amber-500/35 bg-amber-500/[0.06] px-3 py-3 text-[13px] text-amber-900 dark:border-amber-400/25 dark:text-amber-100/85">
          Couldn&apos;t load vendor context automatically — {friendlyError}. Try{" "}
          <span className="text-foreground/90">Refresh from sources</span>.
        </div>
      );
    }
    return (
      <div className="rounded-md border border-dashed border-foreground/15 px-3 py-3 text-[13px] text-foreground/55">
        Vendor context hasn&apos;t loaded yet. It appears here when enrichment completes, or use
        Refresh from sources.
      </div>
    );
  }

  const visibleSources = filterEnrichmentSourcesForResourceList(enrichment.sources, {
    hideUnavailable: hideUnavailableSources,
  });

  if (visibleSources.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-foreground/15 px-3 py-3 text-[13px] text-foreground/55">
        No configured sources returned data for{" "}
        <span className="font-mono text-foreground/80">{enrichment.indicatorValue}</span>.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-[13px] font-medium text-foreground">Vendor claims</span>
        <TooltipInfo>
          What external sources reported for{" "}
          <span className="font-mono">{enrichment.indicatorValue}</span>. We pull what each vendor
          returns — you decide what it means.
        </TooltipInfo>
      </div>

      <ul className="space-y-2">
        {visibleSources.map((source) => (
          <li
            key={source.kind}
            className="rounded-md border border-foreground/10 bg-card/60 px-3 py-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusIcon status={source.status} />
                <div>
                  <div className="text-[14px] font-medium text-foreground">{source.displayName}</div>
                  <div className="text-[11px] text-foreground/65">{source.vendor}</div>
                </div>
              </div>
              {source.quotaUsedPct != null && (
                <span className="text-[11px] font-mono text-foreground/55">
                  quota {Math.round(source.quotaUsedPct * 100)}%
                </span>
              )}
            </div>

            {source.status === "success" &&
              displayableClaimsForVendorUi(source.claims).map((claim) => {
                const row = formatClaimForDisplay(claim, {
                  kind: source.kind,
                  displayName: source.displayName,
                  vendor: source.vendor,
                });
                return (
                  <div
                    key={claim.externalId}
                    className="mt-2 rounded-md border border-foreground/10 bg-foreground/[0.03] px-2.5 py-2 text-[13px] text-foreground/85"
                  >
                    {row.summary}
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-foreground/65">
                      <span className="uppercase tracking-widest">{row.claimTypeLabel}</span>
                      <span className="text-foreground/55">·</span>
                      <span>signal: {row.signal}</span>
                      <span className="text-foreground/55">·</span>
                      <span>confidence {row.confidencePct}%</span>
                      {row.isMassScanner && (
                        <>
                          <span className="text-foreground/55">·</span>
                          <span>mass scanner</span>
                        </>
                      )}
                    </div>
                    {row.tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {row.tags.map((tag) => (
                          <IndicatorTagChip key={tag} tag={tag} />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {source.message && source.status !== "success" && (
              <p
                className={`mt-2 text-[12px] leading-relaxed ${
                  source.status === "skipped"
                    ? "text-amber-800 dark:text-amber-200/80"
                    : "text-foreground/65"
                }`}
              >
                {source.message}
              </p>
            )}
          </li>
        ))}
      </ul>

      {unfilledClaims && unfilledClaims.length > 0 && (
        <div className="rounded-md border border-dashed border-foreground/15 px-3 py-2 text-[12px] text-foreground/55">
          <span className="text-foreground/70">Not returned by configured sources: </span>
          {unfilledClaims.map((c) => c.replace(/_/g, " ")).join(", ")}
        </div>
      )}

      {footer && (
        <p className="text-[11px] text-foreground/55">{footer}</p>
      )}
    </div>
  );
}

function StatusIcon({ status }: { status: EnrichmentResult["sources"][0]["status"] }) {
  switch (status) {
    case "success":
      return (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400/90" />
      );
    case "error":
      return <CircleAlert className="h-4 w-4 shrink-0 text-red-600 dark:text-red-300/90" />;
    case "skipped":
      return <MinusCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300/80" />;
    case "empty":
      return <Info className="h-4 w-4 shrink-0 text-foreground/55" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-foreground/55" />;
  }
}
