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
  } catch (err) {
    errors.push(err instanceof Error ? err.message : "KEV sync failed");
    replaceKevCatalog(SEED_KEV_ENTRIES);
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
