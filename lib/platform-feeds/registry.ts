import { normalizeCveId } from "./cve-id";
import { SEED_EPSS_SCORES, SEED_KEV_ENTRIES, SEED_NVD_RECORDS } from "./seed";
import type {
  CisaKevEntry,
  CvePlatformSnapshot,
  CveRecord,
  EpssScore,
  PlatformFeedSyncSummary,
} from "./types";

interface RegistryState {
  nvd: Map<string, CveRecord>;
  kev: Map<string, CisaKevEntry>;
  epss: Map<string, EpssScore>;
  lastSyncAt: string | null;
}

const state: RegistryState = {
  nvd: new Map(),
  kev: new Map(),
  epss: new Map(),
  lastSyncAt: null,
};

/** CVE ids NVD had no record for on the last live fetch, expiring shortly so a
 *  transient miss (rate limit, not-yet-published id) doesn't get retried on
 *  every single enrichment call for the rest of the process lifetime. */
const NVD_MISS_TTL_MS = 15 * 60 * 1000;
const nvdMissExpiryById = new Map<string, number>();

export function isNvdKnownMiss(cveId: string, nowMs: number = Date.now()): boolean {
  const id = normalizeCveId(cveId);
  const expiresAt = nvdMissExpiryById.get(id);
  if (expiresAt === undefined) return false;
  if (expiresAt <= nowMs) {
    nvdMissExpiryById.delete(id);
    return false;
  }
  return true;
}

export function recordNvdMiss(cveId: string, nowMs: number = Date.now()): void {
  nvdMissExpiryById.set(normalizeCveId(cveId), nowMs + NVD_MISS_TTL_MS);
}

export function clearNvdMiss(cveId: string): void {
  nvdMissExpiryById.delete(normalizeCveId(cveId));
}

let seeded = false;

function upsertNvd(record: CveRecord): void {
  const id = normalizeCveId(record.cveId);
  state.nvd.set(id, { ...record, cveId: id });
  nvdMissExpiryById.delete(id);
}

function upsertKev(entry: CisaKevEntry): void {
  const id = normalizeCveId(entry.cveId);
  state.kev.set(id, { ...entry, cveId: id });
}

function upsertEpss(score: EpssScore): void {
  const id = normalizeCveId(score.cveId);
  state.epss.set(id, { ...score, cveId: id });
}

export function loadPlatformFeedSeed(): void {
  if (seeded) return;
  for (const record of SEED_NVD_RECORDS) upsertNvd(record);
  for (const entry of SEED_KEV_ENTRIES) upsertKev(entry);
  for (const score of SEED_EPSS_SCORES) upsertEpss(score);
  seeded = true;
}

export function getCveSnapshot(cveId: string): CvePlatformSnapshot | null {
  loadPlatformFeedSeed();
  const id = normalizeCveId(cveId);
  const nvd = state.nvd.get(id);
  const kev = state.kev.get(id);
  const epss = state.epss.get(id);
  if (!nvd && !kev && !epss) return null;
  return { cveId: id, nvd, kev, epss };
}

export function isOnKevCatalog(cveId: string): boolean {
  loadPlatformFeedSeed();
  return state.kev.has(normalizeCveId(cveId));
}

export function getPlatformFeedCounts(): { kev: number; epss: number; nvd: number } {
  loadPlatformFeedSeed();
  return { kev: state.kev.size, epss: state.epss.size, nvd: state.nvd.size };
}

export function getPlatformFeedLastSyncAt(): string | null {
  return state.lastSyncAt;
}

export function replaceKevCatalog(entries: CisaKevEntry[]): void {
  state.kev.clear();
  for (const entry of entries) upsertKev(entry);
}

export function mergeEpssScores(scores: EpssScore[]): void {
  for (const score of scores) upsertEpss(score);
}

export function mergeNvdRecords(records: CveRecord[]): void {
  for (const record of records) upsertNvd(record);
}

export function recordPlatformFeedSync(summary: PlatformFeedSyncSummary): void {
  state.lastSyncAt = summary.syncedAt;
}

/** Test / reset hook. */
export function resetPlatformFeedRegistry(): void {
  state.nvd.clear();
  state.kev.clear();
  state.epss.clear();
  state.lastSyncAt = null;
  seeded = false;
  nvdMissExpiryById.clear();
}

export function listKevCveIds(): string[] {
  loadPlatformFeedSeed();
  return [...state.kev.keys()];
}
