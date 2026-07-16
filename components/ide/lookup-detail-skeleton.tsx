"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { inferIndicatorType } from "@/lib/bulk-submit";
import { planVendorEnrichmentTools } from "@/lib/enrichment/vendor-tools";
import { INTEGRATION_CATALOG } from "@/lib/integration-catalog";
import { cn } from "@/lib/utils";

const DISPLAY_NAME_BY_KIND = new Map(
  INTEGRATION_CATALOG.map((entry) => [entry.kind, entry.displayName])
);

function stageCopy(elapsedSeconds: number): string {
  if (elapsedSeconds < 6) return "Querying vendors in parallel…";
  if (elapsedSeconds < 20) return "Normalizing evidence and building the verdict…";
  return "Still working — some vendor APIs respond slowly. Hang tight.";
}

/**
 * Live progress chrome while a lookup is enriching server-side. When the
 * pending value is known, names the vendors actually being queried and shows
 * elapsed time so the wait never reads as a hang.
 */
export function LookupDetailSkeleton({
  className,
  pendingValue,
}: {
  className?: string;
  pendingValue?: string | null;
}) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1_000);
    return () => clearInterval(timer);
  }, []);

  const vendors = useMemo(() => {
    const value = pendingValue?.trim();
    if (!value) return [];
    const indicatorType = inferIndicatorType(value);
    if (!indicatorType) return [];
    const plan = planVendorEnrichmentTools({ indicatorType, mode: "standard" });
    return plan.selectedKinds.map((kind) => DISPLAY_NAME_BY_KIND.get(kind) ?? kind);
  }, [pendingValue]);

  return (
    <div className={cn("space-y-6", className)}>
      <div className="space-y-3">
        {pendingValue ? (
          <>
            <div className="text-[12px] uppercase tracking-[0.14em] text-foreground/55">
              Looking up
            </div>
            <div className="font-mono text-[22px] text-foreground">{pendingValue}</div>
          </>
        ) : (
          <div className="animate-pulse space-y-3" aria-hidden>
            <div className="h-3 w-16 rounded bg-foreground/[0.08]" />
            <div className="h-7 w-4/5 max-w-xl rounded bg-foreground/[0.1]" />
          </div>
        )}
        <div className="flex items-center gap-2 text-[14px] text-foreground/70">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-foreground/55" />
          <span aria-live="polite">{stageCopy(elapsed)}</span>
          {elapsed >= 3 && <span className="text-foreground/45">{elapsed}s</span>}
        </div>
      </div>

      {vendors.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {vendors.map((name) => (
            <span
              key={name}
              className="inline-flex animate-pulse items-center gap-1.5 rounded-full border border-foreground/10 bg-foreground/[0.04] dark:bg-black/20 px-2.5 py-1 text-[12px] text-foreground/75"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400/70" />
              {name}
            </span>
          ))}
        </div>
      )}

      <div className="animate-pulse space-y-6" aria-hidden>
        <div className="flex gap-2">
          {["Overview", "Intelligence", "ATT&CK", "Reports"].map((label) => (
            <div key={label} className="h-8 w-24 rounded-md bg-foreground/[0.05] dark:bg-black/30" />
          ))}
        </div>
        <div className="space-y-3 rounded-lg border border-white/[0.06] bg-foreground/[0.02] p-4">
          <div className="h-3 w-28 rounded bg-foreground/[0.08]" />
          <div className="h-4 w-full rounded bg-foreground/[0.06] dark:bg-black/40" />
          <div className="h-4 w-11/12 rounded bg-foreground/[0.06] dark:bg-black/40" />
          <div className="h-4 w-4/5 rounded bg-foreground/[0.05] dark:bg-black/30" />
        </div>
        <div className="space-y-2">
          <div className="h-3 w-32 rounded bg-foreground/[0.08]" />
          <div className="h-20 w-full rounded-lg bg-foreground/[0.04] dark:bg-black/20" />
        </div>
      </div>
    </div>
  );
}
