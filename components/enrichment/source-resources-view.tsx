"use client";

import type { EnrichmentResult } from "@/lib/enrichment/types";
import { formatClaimForDisplay } from "@/lib/enrichment/format";
import { userFacingError } from "@/lib/user-facing-errors";
import { CheckCircle2, CircleAlert, Info, Loader2, MinusCircle } from "lucide-react";

export function SourceResourcesView({
  enrichment,
  loading,
  footer,
  unfilledClaims,
  loadError,
  hideUnavailableSources = false,
}: {
  enrichment: EnrichmentResult | null;
  loading?: boolean;
  footer?: string;
  unfilledClaims?: string[];
  loadError?: string | null;
  /** Drop vendors that returned nothing because they aren't configured (status: skipped). */
  hideUnavailableSources?: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[13px] text-[#D6D8D8]/70">
          <Loader2 className="h-4 w-4 animate-spin" />
          Querying configured sources…
        </div>
        <p className="text-[13px] text-[#D6D8D8]/55">
          We pull what each vendor returns — you decide what it means.
        </p>
      </div>
    );
  }

  if (!enrichment) {
    if (loadError) {
      const friendlyError = userFacingError(loadError, "enrichment");
      return (
        <div className="rounded-md border border-dashed border-amber-400/25 bg-amber-500/[0.04] px-3 py-3 text-[13px] text-amber-100/85">
          Couldn&apos;t load vendor context automatically — {friendlyError}. Try{" "}
          <span className="text-[#D6D8D8]/90">Refresh from sources</span>.
        </div>
      );
    }
    return (
      <div className="rounded-md border border-dashed border-white/15 px-3 py-3 text-[13px] text-[#D6D8D8]/55">
        Vendor context hasn&apos;t loaded yet. It appears here when enrichment completes, or use
        Refresh from sources.
      </div>
    );
  }

  const visibleSources = hideUnavailableSources
    ? enrichment.sources.filter((source) => source.status !== "skipped")
    : enrichment.sources;

  if (visibleSources.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-white/15 px-3 py-3 text-[13px] text-[#D6D8D8]/55">
        No configured sources returned data for{" "}
        <span className="font-mono text-[#D6D8D8]/80">{enrichment.indicatorValue}</span>.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[#D6D8D8]/65">
        What external sources reported for{" "}
        <span className="font-mono text-[#D6D8D8]">{enrichment.indicatorValue}</span>. These are
        inputs to your decision — not platform conclusions.
      </p>

      <ul className="space-y-2">
        {visibleSources.map((source) => (
          <li
            key={source.kind}
            className="rounded-md border border-white/[0.08] bg-white/[0.02] px-3 py-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusIcon status={source.status} />
                <div>
                  <div className="text-[14px] font-medium text-[#D6D8D8]">{source.displayName}</div>
                  <div className="text-[11px] text-[#D6D8D8]/50">{source.vendor}</div>
                </div>
              </div>
              {source.quotaUsedPct != null && (
                <span className="text-[11px] font-mono text-[#D6D8D8]/45">
                  quota {Math.round(source.quotaUsedPct * 100)}%
                </span>
              )}
            </div>

            {source.status === "success" &&
              source.claims.map((claim) => {
                const row = formatClaimForDisplay(claim, {
                  kind: source.kind,
                  displayName: source.displayName,
                  vendor: source.vendor,
                });
                return (
                  <div
                    key={claim.externalId}
                    className="mt-2 rounded border border-white/[0.06] bg-black/20 px-2.5 py-2 text-[13px] text-[#D6D8D8]/85"
                  >
                    {row.summary}
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-[#D6D8D8]/50">
                      <span className="uppercase tracking-widest">{row.claimTypeLabel}</span>
                      <span>·</span>
                      <span>signal: {row.signal}</span>
                      <span>·</span>
                      <span>confidence {row.confidencePct}%</span>
                      {row.isMassScanner && (
                        <>
                          <span>·</span>
                          <span>mass scanner</span>
                        </>
                      )}
                    </div>
                    {row.tags.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-[#D6D8D8]/40">
                        {row.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-white/[0.04] px-1.5 py-0.5 font-mono"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {source.message && (
              <p
                className={`mt-2 text-[12px] leading-relaxed ${
                  source.status === "success"
                    ? "text-amber-200/75"
                    : source.status === "skipped"
                      ? "text-amber-200/80"
                      : "text-[#D6D8D8]/55"
                }`}
              >
                {source.message}
              </p>
            )}
          </li>
        ))}
      </ul>

      {unfilledClaims && unfilledClaims.length > 0 && (
        <div className="rounded-md border border-dashed border-white/15 px-3 py-2 text-[12px] text-[#D6D8D8]/55">
          <span className="text-[#D6D8D8]/70">Not returned by configured sources: </span>
          {unfilledClaims.map((c) => c.replace(/_/g, " ")).join(", ")}
        </div>
      )}

      {footer && (
        <p className="text-[11px] text-[#D6D8D8]/45">{footer}</p>
      )}
    </div>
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
    case "empty":
      return <Info className="h-4 w-4 shrink-0 text-[#D6D8D8]/45" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-[#D6D8D8]/45" />;
  }
}
