// Wire workbench watchlists into connector pull config. GreyNoise expects IPs;
// VirusTotal accepts any IOC shape on its watchlist field.

import type { IntegrationKind, Watchlist } from "./types";
import { normalizeWatchlistValue } from "./saved-searches";

const WATCHLIST_PULL_KINDS = new Set<IntegrationKind>(["greynoise", "virustotal"]);

export function isWatchlistAwareKind(kind: IntegrationKind): boolean {
  return WATCHLIST_PULL_KINDS.has(kind);
}

export function collectWatchlistValues(watchlists: Watchlist[]): string[] {
  const seen = new Set<string>();
  const values: string[] = [];
  for (const wl of watchlists) {
    for (const raw of wl.values) {
      const norm = normalizeWatchlistValue(raw);
      if (!norm || seen.has(norm)) continue;
      seen.add(norm);
      values.push(raw.trim());
    }
  }
  return values;
}

function isIpv4(value: string): boolean {
  const norm = normalizeWatchlistValue(value);
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(norm)) return false;
  return norm.split(".").every((octet) => {
    const n = Number(octet);
    return n >= 0 && n <= 255;
  });
}

/** Merge tenant watchlists into adapter config before a pull. */
export function mergeWatchlistConfig(
  kind: IntegrationKind,
  config: Record<string, unknown>,
  watchlists: Watchlist[]
): Record<string, unknown> {
  if (!isWatchlistAwareKind(kind)) return config;

  const fromWatchlists = collectWatchlistValues(watchlists);
  if (fromWatchlists.length === 0) return config;

  if (kind === "greynoise") {
    const ips = fromWatchlists.filter(isIpv4);
    const manual = Array.isArray(config.watchlistIps)
      ? (config.watchlistIps as string[])
      : [];
    const merged = dedupeStrings([...manual, ...ips]);
    return merged.length > 0 ? { ...config, watchlistIps: merged } : config;
  }

  if (kind === "virustotal") {
    const manual = Array.isArray(config.watchlist) ? (config.watchlist as string[]) : [];
    const merged = dedupeStrings([...manual, ...fromWatchlists]);
    return { ...config, watchlist: merged };
  }

  return config;
}

function dedupeStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const norm = normalizeWatchlistValue(v);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(v);
  }
  return out;
}

export function watchlistSyncSummary(
  kind: IntegrationKind,
  watchlists: Watchlist[]
): { watchlistCount: number; valueCount: number; ipCount?: number } | null {
  if (!isWatchlistAwareKind(kind)) return null;
  const values = collectWatchlistValues(watchlists);
  if (kind === "greynoise") {
    const ips = values.filter(isIpv4);
    return {
      watchlistCount: watchlists.length,
      valueCount: values.length,
      ipCount: ips.length,
    };
  }
  return { watchlistCount: watchlists.length, valueCount: values.length };
}
