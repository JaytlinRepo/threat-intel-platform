import { normalizeCveId } from "./cve-id";
import { refreshPlatformReferenceForCves } from "./fetch-reference";
import {
  getPlatformFeedCounts,
  loadPlatformFeedSeed,
  mergeEpssScores,
  mergeNvdRecords,
  recordPlatformFeedSync,
  replaceKevCatalog,
} from "./registry";
import { SEED_EPSS_SCORES, SEED_KEV_ENTRIES, SEED_NVD_RECORDS } from "./seed";
import type { CisaKevEntry, EpssScore, PlatformFeedSyncSummary } from "./types";

const CISA_KEV_URL =
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";

interface CisaKevFeed {
  vulnerabilities?: Array<{
    cveID: string;
    vendorProject: string;
    product: string;
    vulnerabilityName: string;
    dateAdded: string;
    shortDescription: string;
    requiredAction: string;
    dueDate: string;
    knownRansomwareCampaignUse?: string;
    notes?: string;
  }>;
}

function parseKevFeed(json: CisaKevFeed): CisaKevEntry[] {
  const rows = json.vulnerabilities ?? [];
  return rows
    .filter((row) => row.cveID)
    .map((row) => ({
      cveId: normalizeCveId(row.cveID),
      vendorProject: row.vendorProject,
      product: row.product,
      vulnerabilityName: row.vulnerabilityName,
      dateAdded: row.dateAdded,
      shortDescription: row.shortDescription,
      requiredAction: row.requiredAction,
      dueDate: row.dueDate,
      knownRansomwareCampaignUse: row.knownRansomwareCampaignUse,
      notes: row.notes,
    }));
}

// --- In-process KEV catalog freshness (LOOKUP path) ---------------------------
// Scheduled syncs run in the worker process, but the platform-feeds registry is
// per-process in-memory. So the API/lookup process keeps its own KEV catalog
// fresh here, TTL-gated + deduped, so live lookups get full KEV coverage.
const KEV_CATALOG_TTL_MS = 24 * 60 * 60 * 1000; // CISA updates ~daily
const KEV_RETRY_BACKOFF_MS = 5 * 60 * 1000; // don't hammer CISA on failure
let kevLastSyncAt = 0; // last SUCCESSFUL live sync
let kevLastAttemptAt = 0; // last attempt (success or failure)
let kevRefreshInFlight: Promise<boolean> | null = null;

/** Fetch the live CISA KEV catalog into the in-process registry. Returns whether
 *  the live fetch succeeded; on failure the existing/seed catalog is retained. */
export async function refreshKevCatalog(): Promise<boolean> {
  try {
    const kev = await fetchKevCatalog();
    replaceKevCatalog(kev);
    kevLastSyncAt = Date.now();
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensure the in-process KEV catalog is fresh. TTL-gated (returns immediately when
 * fresh), deduped (concurrent callers share one fetch), and backoff-limited on
 * failure. Awaitable (bounded by the caller's timeout) or fire-and-forget.
 */
export function ensureKevCatalogFresh(ttlMs = KEV_CATALOG_TTL_MS): Promise<boolean> {
  const now = Date.now();
  if (now - kevLastSyncAt < ttlMs) return Promise.resolve(true);
  if (now - kevLastAttemptAt < KEV_RETRY_BACKOFF_MS) return Promise.resolve(false);
  if (!kevRefreshInFlight) {
    kevLastAttemptAt = now;
    kevRefreshInFlight = refreshKevCatalog().finally(() => {
      kevRefreshInFlight = null;
    });
  }
  return kevRefreshInFlight;
}

/** Test hook — clear the in-process KEV freshness state. */
export function resetKevCatalogFreshness(): void {
  kevLastSyncAt = 0;
  kevLastAttemptAt = 0;
  kevRefreshInFlight = null;
}

async function fetchKevCatalog(): Promise<CisaKevEntry[]> {
  const response = await fetch(CISA_KEV_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) {
    throw new Error(`CISA KEV fetch failed: HTTP ${response.status}`);
  }
  const json = (await response.json()) as CisaKevFeed;
  const entries = parseKevFeed(json);
  if (entries.length === 0) {
    throw new Error("CISA KEV feed returned no entries");
  }
  return entries;
}

/**
 * Sync platform reference corpora (KEV live, NVD/EPSS for tracked CVEs).
 * Ops/cron managed — not tenant connectors.
 */
export async function syncPlatformFeeds(trackedCveIds: string[] = []): Promise<PlatformFeedSyncSummary> {
  loadPlatformFeedSeed();
  const errors: string[] = [];
  let kevFetched = false;
  let epssFetched = false;
  let nvdFetched = false;

  try {
    const kev = await fetchKevCatalog();
    replaceKevCatalog(kev);
    kevFetched = true;
    kevLastSyncAt = Date.now();
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "KEV sync failed");
    // Retain the existing catalog on a transient failure — clobbering a live
    // catalog (~1,200 CVEs) with the 3-entry seed would drop KEV coverage for
    // every real CVE until the next successful sync. Seed is already loaded as a
    // floor by loadPlatformFeedSeed(); only fall back when nothing is loaded yet.
    if (getPlatformFeedCounts().kev === 0) replaceKevCatalog(SEED_KEV_ENTRIES);
  }

  mergeNvdRecords(SEED_NVD_RECORDS);
  mergeEpssScores(SEED_EPSS_SCORES);

  const cveTargets = [
    ...new Set([
      ...SEED_NVD_RECORDS.map((r) => r.cveId),
      ...trackedCveIds.map(normalizeCveId),
    ]),
  ];

  try {
    const { nvdCount, epssCount } = await refreshPlatformReferenceForCves(cveTargets);
    nvdFetched = nvdCount > 0;
    epssFetched = epssCount > 0;
    if (epssCount === 0 && cveTargets.length > 0) {
      mergeEpssScores(SEED_EPSS_SCORES);
      epssFetched = true;
    }
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "NVD/EPSS sync failed");
    mergeEpssScores(SEED_EPSS_SCORES);
    epssFetched = true;
  }

  const counts = getPlatformFeedCounts();
  const summary: PlatformFeedSyncSummary = {
    syncedAt: new Date().toISOString(),
    kevCount: counts.kev,
    epssCount: counts.epss,
    nvdCount: counts.nvd,
    kevFetched,
    epssFetched: epssFetched || nvdFetched,
    errors,
  };
  recordPlatformFeedSync(summary);
  return summary;
}
