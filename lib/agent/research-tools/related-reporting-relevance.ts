// Related-reporting narrowing. A scoped web search for an indicator returns a
// mix of real coverage (an advisory that names the IP, the malware family, or a
// CVE it exploits) and vendor landing pages that merely matched generic
// keywords ("threat intelligence", "daily advisories"). Rendering all of them
// is a data dump: a link to a vendor homepage doesn't change the analyst's next
// action.
//
// We keep a citation only if it names one of the indicator's SPECIFIC named
// entities — its value, attributed malware family, or an associated CVE. Never
// generic behavior ("brute-force"), which is what would refill the strip with
// noise. Results are ranked by which entity matched: an exact indicator-value
// hit (someone else reported THIS thing) outranks family/CVE coverage (the same
// threat, written up), which outranks nothing. One citation per source host.

import type { AgentWebCitation } from "@/lib/agent/types";

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** A named entity the indicator is actually tied to, with a display tier. */
export interface ReportingNeedle {
  /** The literal string to match in titles/snippets (indicator value, family, CVE id). */
  value: string;
  /** Lower = stronger corroboration. 0 = the indicator itself, 1 = attributed entity. */
  tier: number;
}

/** Earliest (lowest-tier) needle a citation names, or null if it names none. */
function matchedTier(item: AgentWebCitation, needles: ReportingNeedle[]): number | null {
  const hay = `${item.title} ${item.snippet ?? ""}`.toLowerCase();
  let best: number | null = null;
  for (const needle of needles) {
    if (needle.value.length === 0) continue;
    if (hay.includes(needle.value.toLowerCase())) {
      best = best === null ? needle.tier : Math.min(best, needle.tier);
    }
  }
  return best;
}

/**
 * Filter → rank → dedupe a related-reporting citation list for display.
 *
 * Keeps only citations that name one of the indicator's specific entities,
 * orders them by corroboration strength (indicator-value hits first, then
 * attributed family/CVE), and preserves the search's own order within a tier.
 * Generic vendor pages that name none are dropped rather than padded in — fewer
 * honest results beat a full list of noise. One citation per source host.
 */
export function narrowRelatedReporting(
  items: AgentWebCitation[],
  opts: { needles: ReportingNeedle[]; limit: number }
): AgentWebCitation[] {
  const scored: { item: AgentWebCitation; tier: number; order: number }[] = [];
  items.forEach((item, order) => {
    const tier = matchedTier(item, opts.needles);
    if (tier === null) return;
    scored.push({ item, tier, order });
  });

  const seenHosts = new Set<string>();
  const out: AgentWebCitation[] = [];
  for (const { item } of scored.sort((a, b) => a.tier - b.tier || a.order - b.order)) {
    const key = hostOf(item.url) ?? item.url;
    if (seenHosts.has(key)) continue;
    seenHosts.add(key);
    out.push(item);
    if (out.length >= opts.limit) break;
  }
  return out;
}
