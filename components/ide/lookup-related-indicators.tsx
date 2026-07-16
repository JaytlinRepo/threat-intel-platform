"use client";

import { useMemo, useState } from "react";
import { ArrowUpRight, ExternalLink } from "lucide-react";
import { useIdeLookup } from "@/components/ide/ide-lookup-context";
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

/**
 * One-click pivot surface — passive-DNS and co-occurrence peers derived from
 * the enrichment on screen. Clicking a peer runs a fresh lookup on it, so the
 * analyst can move through related infrastructure without leaving the tool.
 */
export function LookupRelatedIndicators({
  enrichment,
}: {
  enrichment: EnrichmentResult;
}) {
  const ctx = useIdeLookup();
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
    if (!ctx) return;
    setPivoting(value);
    void Promise.resolve(ctx.runLookup(value)).finally(() => setPivoting(null));
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[13px] uppercase tracking-[0.14em] text-foreground/55">
          Related indicators · {related.length}
        </h3>
        {vtUrl && (
          <a
            href={vtUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] text-foreground/55 hover:text-foreground/85"
          >
            VirusTotal graph
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        )}
      </div>
      <p className="mb-2.5 text-[12px] text-foreground/50">
        Passive-DNS and co-occurrence peers from vendor data — click to look one up.
      </p>
      <ul className="space-y-1.5">
        {shown.map((peer) => (
          <li key={`${peer.type}:${peer.value}`}>
            <button
              type="button"
              onClick={() => pivot(peer.value)}
              disabled={!ctx || pivoting !== null}
              className="group flex w-full min-w-0 items-center gap-2 rounded-md border border-white/[0.08] bg-foreground/[0.02] px-2.5 py-1.5 text-left transition-colors hover:border-sky-400/25 hover:bg-sky-500/[0.08] disabled:opacity-60"
              title={`Look up ${peer.value}`}
            >
              <span className="shrink-0 rounded bg-foreground/[0.06] dark:bg-black/40 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-foreground/65">
                {TYPE_LABEL[peer.type] ?? peer.type}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground/90">
                {peer.value}
              </span>
              {peer.relation && (
                <span className="shrink-0 text-[10px] text-foreground/45">{peer.relation}</span>
              )}
              <ArrowUpRight
                className="h-3.5 w-3.5 shrink-0 text-foreground/35 transition-colors group-hover:text-sky-300/80"
                aria-hidden
              />
            </button>
          </li>
        ))}
      </ul>
      {overflow > 0 && (
        <p className="mt-2 text-[12px] text-foreground/45">
          …and {overflow} more{vtUrl ? " — open the VirusTotal graph for the full set." : "."}
        </p>
      )}
      {!ctx && (
        <p className="mt-2 text-[11px] text-foreground/40">
          Open this from the Lookup workspace to pivot on a peer.
        </p>
      )}
    </div>
  );
}
