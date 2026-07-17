// Comma-aware lookup search — active segment drives typeahead; all segments submit on Enter.

import { parseLookupInput } from "@/lib/ide/lookup-quota";
import { refangIndicatorValue } from "@/lib/indicator-normalize";
import { isValidCveId, normalizeCveId } from "@/lib/platform-feeds/cve-id";

export function splitLookupSearchInput(raw: string): {
  completedSegments: string[];
  activeSegment: string;
} {
  const parts = raw.split(",");
  const activeSegment = parts[parts.length - 1] ?? "";
  const completedSegments = parts
    .slice(0, -1)
    .map((part) => refangIndicatorValue(part).trim())
    .filter(Boolean);
  return { completedSegments, activeSegment };
}

export function activeSuggestPrefix(raw: string): string {
  return splitLookupSearchInput(raw).activeSegment;
}

export function applySuggestionToLookupInput(fullQuery: string, suggestionValue: string): string {
  const lastComma = fullQuery.lastIndexOf(",");
  if (lastComma === -1) return suggestionValue;
  return `${fullQuery.slice(0, lastComma + 1)}${suggestionValue}`;
}

export function collectLookupSegments(raw: string): string[] {
  const { completedSegments, activeSegment } = splitLookupSearchInput(raw);
  const active = activeSegment.trim();
  return [...completedSegments, ...(active ? [active] : [])];
}

/** Split mixed paste input into CVE dossier ids vs IOC values. */
export function partitionLookupSegments(segments: string[]): {
  cveIds: string[];
  indicatorValues: string[];
} {
  const cveIds: string[] = [];
  const indicatorValues: string[] = [];
  const seenCves = new Set<string>();
  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    if (isValidCveId(trimmed)) {
      const cveId = normalizeCveId(trimmed);
      if (seenCves.has(cveId)) continue;
      seenCves.add(cveId);
      cveIds.push(cveId);
      continue;
    }
    indicatorValues.push(trimmed);
  }
  return { cveIds, indicatorValues };
}

export function lookupSegmentKey(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return parseLookupInput(trimmed).value;
  } catch {
    return refangIndicatorValue(trimmed).toLowerCase();
  }
}

export function hasDuplicateLookupSegments(segments: string[]): boolean {
  const seen = new Set<string>();
  for (const segment of segments) {
    const key = lookupSegmentKey(segment);
    if (!key) continue;
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}

export function lookupSegmentAlreadyPresent(segment: string, priorSegments: string[]): boolean {
  const key = lookupSegmentKey(segment);
  if (!key) return false;
  return priorSegments.some((prior) => lookupSegmentKey(prior) === key);
}

export function newCompletedSegments(previousRaw: string, nextRaw: string): string[] {
  const previous = splitLookupSearchInput(previousRaw).completedSegments;
  const next = splitLookupSearchInput(nextRaw).completedSegments;
  return next.slice(previous.length);
}
