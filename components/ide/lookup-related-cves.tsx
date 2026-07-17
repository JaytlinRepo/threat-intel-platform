"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ShieldAlert } from "lucide-react";
import { KevBadge } from "@/components/badges/kev-badge";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
import { collectLookupRelatedCves } from "@/lib/ide/lookup-related-cves";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import { cn } from "@/lib/utils";

/**
 * Vendor-surfaced CVEs on a Lookup indicator — click opens the CVE dossier
 * (same shared Usage pool as a new IOC lookup).
 */
export function LookupRelatedCves({ enrichment }: { enrichment: EnrichmentResult }) {
  const ctx = useIdeLookup();
  const [opening, setOpening] = useState<string | null>(null);
  const related = useMemo(() => collectLookupRelatedCves(enrichment), [enrichment]);

  if (related.length === 0) return null;

  const open = (cveId: string) => {
    if (!ctx) return;
    setOpening(cveId);
    void Promise.resolve(ctx.openCveDossier(cveId)).finally(() => setOpening(null));
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          Related CVEs · {related.length}
        </h3>
      </div>
      <ul className="space-y-1.5">
        {related.map((row) => {
          const busy = opening === row.cveId;
          return (
            <li key={row.cveId}>
              <button
                type="button"
                disabled={!ctx || busy || Boolean(opening)}
                onClick={() => open(row.cveId)}
                className={cn(
                  "group flex w-full items-start gap-2 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-left transition-colors",
                  "hover:border-foreground/20 hover:bg-foreground/[0.05]",
                  "disabled:cursor-wait disabled:opacity-70"
                )}
              >
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/55" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[13px] font-medium text-foreground">
                      {row.cveId}
                    </span>
                    {row.onKev ? <KevBadge /> : null}
                    {row.cvssV3Score != null ? (
                      <span className="font-mono text-[11px] tabular-nums text-foreground/55">
                        CVSS {row.cvssV3Score.toFixed(1)}
                        {row.cvssV3Severity ? ` · ${row.cvssV3Severity}` : ""}
                      </span>
                    ) : null}
                  </span>
                  {row.description ? (
                    <span className="mt-0.5 line-clamp-2 block text-[12px] text-foreground/60">
                      {row.description}
                    </span>
                  ) : null}
                </span>
                <ArrowUpRight
                  className={cn(
                    "mt-0.5 h-3.5 w-3.5 shrink-0 text-foreground/40 transition-colors",
                    "group-hover:text-foreground/70",
                    busy && "animate-pulse"
                  )}
                  aria-hidden
                />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
