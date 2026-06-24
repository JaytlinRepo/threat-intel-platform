// Client-side brief cache — one synthesis per tenant + indicator per week.

import type {
  IndicatorAgentBrief,
  IndicatorBriefSource,
} from "./indicator-brief-types";
import type { IndicatorSuggestedStep } from "./indicator-suggested-actions";

/** Align with vendor enrichment reuse window. */
export const INDICATOR_BRIEF_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const INDICATOR_BRIEF_STORAGE_PREFIX = "tip:indicator-brief:";

export type IndicatorBriefCacheEntry = {
  brief: IndicatorAgentBrief;
  suggestedSteps: IndicatorSuggestedStep[];
  source: IndicatorBriefSource;
  stepsSource: IndicatorBriefSource;
  cachedAt: string;
};

const memory = new Map<string, IndicatorBriefCacheEntry>();
const MAX_MEMORY_ENTRIES = 40;

export function indicatorBriefStorageKey(tenantId: string, indicatorId: string): string {
  return `${tenantId}:${indicatorId}`;
}

function localKey(tenantId: string, indicatorId: string): string {
  return `${INDICATOR_BRIEF_STORAGE_PREFIX}${indicatorBriefStorageKey(tenantId, indicatorId)}`;
}

export function isIndicatorBriefFresh(cachedAt: string, nowMs = Date.now()): boolean {
  const at = Date.parse(cachedAt);
  if (Number.isNaN(at)) return false;
  return nowMs - at < INDICATOR_BRIEF_TTL_MS;
}

function readLocalStorage(tenantId: string, indicatorId: string): IndicatorBriefCacheEntry | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(localKey(tenantId, indicatorId));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as IndicatorBriefCacheEntry;
    if (!parsed?.cachedAt || !parsed.brief) return undefined;
    if (!isIndicatorBriefFresh(parsed.cachedAt)) {
      window.localStorage.removeItem(localKey(tenantId, indicatorId));
      return undefined;
    }
    return parsed;
  } catch {
    return undefined;
  }
}

function writeLocalStorage(
  tenantId: string,
  indicatorId: string,
  entry: IndicatorBriefCacheEntry
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(localKey(tenantId, indicatorId), JSON.stringify(entry));
  } catch {
    // Memory cache still helps within the session.
  }
}

function touchMemory(key: string, entry: IndicatorBriefCacheEntry): void {
  if (memory.has(key)) memory.delete(key);
  memory.set(key, entry);
  while (memory.size > MAX_MEMORY_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

export function getStoredIndicatorBrief(
  tenantId: string,
  indicatorId: string
): IndicatorBriefCacheEntry | undefined {
  const key = indicatorBriefStorageKey(tenantId, indicatorId);
  const mem = memory.get(key);
  if (mem && isIndicatorBriefFresh(mem.cachedAt)) {
    touchMemory(key, mem);
    return mem;
  }

  const fromDisk = readLocalStorage(tenantId, indicatorId);
  if (fromDisk) {
    touchMemory(key, fromDisk);
    return fromDisk;
  }
  return undefined;
}

export function setStoredIndicatorBrief(
  tenantId: string,
  indicatorId: string,
  input: Omit<IndicatorBriefCacheEntry, "cachedAt"> & { cachedAt?: string }
): void {
  const key = indicatorBriefStorageKey(tenantId, indicatorId);
  const entry: IndicatorBriefCacheEntry = {
    ...input,
    cachedAt: input.cachedAt ?? new Date().toISOString(),
  };
  touchMemory(key, entry);
  writeLocalStorage(tenantId, indicatorId, entry);
}

export function clearIndicatorBriefCache(): void {
  memory.clear();
  if (typeof window === "undefined") return;
  const prefix = INDICATOR_BRIEF_STORAGE_PREFIX;
  const toRemove: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k?.startsWith(prefix)) toRemove.push(k);
  }
  for (const k of toRemove) window.localStorage.removeItem(k);
}

/** @internal */
export function indicatorBriefMemoryCacheSize(): number {
  return memory.size;
}
