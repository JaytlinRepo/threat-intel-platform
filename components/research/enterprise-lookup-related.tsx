"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ExternalLink } from "lucide-react";
import { useEnterpriseLookup } from "@/components/research/enterprise-lookup-provider";
import {
  collectRelatedIndicators,
  virustotalRelationsUrl,
  MAX_RELATED_INDICATORS,
} from "@/lib/enrichment/related-indicators";
import type { EnrichmentResult } from "@/lib/enrichment/types";
import type { IndicatorType } from "@/lib/types";

const TYPE_LABEL: Record<string, string> = {
  ip: "IP",
  domain: "Domain",
  url: "URL",
  hash_sha256: "SHA-256",
  hash_md5: "MD5",
  email: "Email",
};

/** Pivot related IOCs into another personal research lookup (never inventory). */
export function EnterpriseLookupRelatedIndicators({
  enrichment,
}: {
  enrichment: EnrichmentResult;
}) {
  const lookup = useEnterpriseLookup();
  const [pivoting, setPivoting] = useState<string | null>(null);

  const related = useMemo(() => collectRelatedIndicators(enrichment), [enrichment]);
  const vtUrl = virustotalRelationsUrl(
    enrichment.indicatorType as IndicatorType,
    enrichment.indicatorValue
  );

  const shown = related.slice(0, MAX_RELATED_INDICATORS);
  const overflow = related.length - shown.length;

  if (related.length === 0) {
    return (
      <div>
        <h3 className="mb-2 text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          Related indicators
        </h3>
        <p className="text-[13px] text-foreground/55">
          No passive-DNS or co-occurrence peers in the current vendor data.
          {vtUrl ? " Check the full relationship graph on VirusTotal." : ""}
        </p>
        {vtUrl && (
          <a
            href={vtUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-[12px] text-foreground/70 underline hover:text-foreground"
          >
            VirusTotal relations
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      </div>
    );
  }

  const pivot = (value: string) => {
    setPivoting(value);
    void Promise.resolve(lookup.runLookup(value)).finally(() => setPivoting(null));
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          Related indicators · {related.length}
        </h3>
        <p className="text-[11px] text-foreground/50">Research pivot — not inventory</p>
      </div>
      <ul className="space-y-1.5">
        {shown.map((peer) => {
          const key = `${peer.type}:${peer.value}`;
          const busy = pivoting === peer.value;
          return (
            <li key={key}>
              <button
                type="button"
                disabled={lookup.busy || busy}
                onClick={() => pivot(peer.value)}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-foreground/10 bg-foreground/[0.02] px-3 py-2 text-left hover:bg-foreground/[0.04] disabled:opacity-60"
              >
                <div className="min-w-0">
                  <div className="font-mono text-[13px] text-foreground truncate">
                    {peer.value}
                  </div>
                  <div className="mt-0.5 text-[11px] text-foreground/55">
                    {TYPE_LABEL[peer.type] ?? peer.type}
                    {peer.relation ? ` · ${peer.relation}` : ""}
                  </div>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-foreground/55" />
              </button>
            </li>
          );
        })}
      </ul>
      {overflow > 0 && (
        <p className="mt-2 text-[12px] text-foreground/55">
          +{overflow} more peer{overflow === 1 ? "" : "s"} not shown
        </p>
      )}
    </div>
  );
}
