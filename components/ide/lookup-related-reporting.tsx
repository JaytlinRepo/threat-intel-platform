"use client";

import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Newspaper } from "lucide-react";
import { agentWebSearchAction } from "@/lib/agent/web-search-actions";
import { ideMalwareFamilyAliasesAction } from "@/lib/ide/lookup-actions";
import { extractIndicatorAssociations } from "@/lib/agent/research-tools/indicator-associations";
import {
  narrowRelatedReporting,
  type ReportingNeedle,
} from "@/lib/agent/research-tools/related-reporting-relevance";
import type { AgentWebCitation } from "@/lib/agent/types";
import type { EnrichmentResult } from "@/lib/enrichment/types";

/** Cap the inline reporting list — the full research surface stays in Feeds. */
const MAX_ITEMS = 4;

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Autonomous "Related reporting" strip. On viewing an indicator, this quietly
 * runs a scoped web search (blending the analyst's subscribed feeds server-side)
 * and surfaces the most relevant advisories/articles inline — no chat, no prompt.
 * Prefers the attributed malware family (more likely to have written coverage)
 * over the bare indicator value. Renders nothing unless a live search returned
 * results, so clean indicators stay uncluttered.
 */
export function LookupRelatedReporting({ enrichment }: { enrichment: EnrichmentResult }) {
  const { query, topic, needles, families } = useMemo(() => {
    const { malwareFamilies, cves } = extractIndicatorAssociations(enrichment);
    const indicatorValue = enrichment.indicatorValue;
    const familyNames = malwareFamilies.map((m) => m.family);

    // A citation is only kept if it names one of THESE specific entities. Tier 0
    // (the indicator value itself) is the strongest corroboration — someone else
    // reported THIS thing. Tier 1 is the attributed threat written up under its
    // own name (malware family or an exploited CVE). Generic behavior words are
    // deliberately absent: they would refill the strip with noise.
    const built: ReportingNeedle[] = [{ value: indicatorValue, tier: 0 }];
    for (const family of familyNames) built.push({ value: family, tier: 1 });
    for (const { cveId } of cves) built.push({ value: cveId, tier: 1 });

    const family = familyNames[0];
    if (family) {
      return {
        topic: family,
        needles: built,
        families: familyNames,
        query: `latest ${family} advisories and threat reports`,
      };
    }
    return {
      topic: indicatorValue,
      needles: built,
      families: familyNames,
      query: `${indicatorValue} threat intel and advisories`,
    };
  }, [enrichment]);

  const [status, setStatus] = useState<"loading" | "done">("loading");
  const [items, setItems] = useState<AgentWebCitation[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setItems([]);
    // Run the search and the family-alias resolution together: aliases widen the
    // tier-1 needles so coverage written under a family's other name (Escobar →
    // Aberebot) still matches. Aliases are best-effort — an empty result just
    // leaves the un-expanded needles.
    void Promise.all([
      agentWebSearchAction({ query }),
      families.length > 0
        ? ideMalwareFamilyAliasesAction({ families }).catch(() => [] as string[])
        : Promise.resolve([] as string[]),
    ])
      .then(([res, aliases]) => {
        if (cancelled) return;
        const expanded: ReportingNeedle[] = [
          ...needles,
          ...aliases.map((value) => ({ value, tier: 1 })),
        ];
        // Only surface real reporting — skip deterministic portal/search-hub
        // links, then keep only citations that actually name this indicator or
        // its attributed topic (drops generic vendor landing pages).
        const live = res.ok && res.live ? res.citations ?? [] : [];
        setItems(narrowRelatedReporting(live, { needles: expanded, limit: MAX_ITEMS }));
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setStatus("done");
      });
    return () => {
      cancelled = true;
    };
  }, [query, needles, families]);

  // Nothing to show and no longer searching → render nothing (keeps clean
  // indicators from carrying an empty section).
  if (status === "done" && items.length === 0) return null;

  return (
    <div className="mt-3 border-t border-white/[0.06] pt-3">
      <div className="mb-1.5 flex items-center gap-1.5">
        <Newspaper className="h-3 w-3 text-foreground/40" aria-hidden />
        <span className="text-[10px] uppercase tracking-widest text-foreground/40">
          Related reporting
        </span>
        {status === "loading" && (
          <span className="text-[10px] uppercase tracking-widest text-foreground/25 animate-pulse">
            · searching {topic}…
          </span>
        )}
      </div>
      <ul className="space-y-1.5">
        {items.map((item) => {
          const host = hostnameOf(item.url);
          return (
            <li key={item.url}>
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="group block rounded px-1.5 py-1 transition-colors hover:bg-foreground/[0.05]"
              >
                <div className="flex items-start gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-[12.5px] leading-5 text-foreground/70 transition-colors group-hover:text-foreground/95">
                    {item.title}
                  </span>
                  <ExternalLink
                    className="mt-0.5 h-3 w-3 shrink-0 text-foreground/25 transition-colors group-hover:text-sky-300/70"
                    aria-hidden
                  />
                </div>
                {(host || item.snippet) && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-[10.5px] leading-4 text-foreground/35">
                    {host && <span className="shrink-0 text-foreground/45">{host}</span>}
                    {host && item.snippet && <span aria-hidden>·</span>}
                    {item.snippet && <span className="min-w-0 flex-1 truncate">{item.snippet}</span>}
                  </div>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
