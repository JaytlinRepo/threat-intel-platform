// Comma-aware lookup search — active segment drives typeahead; all segments submit on Enter.

import { parseLookupInput } from "@/lib/ide/lookup-quota";
import { extractIocsFromText } from "@/lib/agent/attachments";
import { refangIndicatorValue } from "@/lib/indicator-normalize";
import { isValidCveId, normalizeCveId } from "@/lib/platform-feeds/cve-id";
import { isMalwareQueryCandidate } from "@/lib/ide/malware-detect";
import { isThreatActorQueryCandidate } from "@/lib/ide/threat-actor-detect";

/**
 * Turn pasted clipboard text into a lookup-ready value, or `null` to let the
 * browser paste it verbatim. Two wins for analysts:
 *  - a single defanged token (`hxxp://evil[.]com`, `1[.]2[.]3[.]4`) is refanged
 *    in place;
 *  - a messy/multi-line paste (a report paragraph) is run through the IOC
 *    extractor and collapsed to a comma-separated, de-duplicated indicator list.
 * A clean single indicator returns `null` so normal typing/typeahead is intact.
 */
export function pastedLookupValue(pasted: string): string | null {
  const trimmed = pasted.trim();
  if (!trimmed) return null;

  const looksFreeform = /\s/.test(trimmed) || trimmed.length > 160;
  if (looksFreeform) {
    const iocs = extractIocsFromText(pasted);
    if (iocs.length === 0) return null; // maybe a CVE id or malware name — paste as-is
    return iocs.map((ioc) => ioc.value).join(", ");
  }

  if (!trimmed.includes(",")) {
    const refanged = refangIndicatorValue(trimmed);
    if (refanged && refanged !== trimmed) return refanged;
  }
  return null;
}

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

/** Split mixed input into CVE ids, threat-actor queries, malware queries, and IOC values. */
export function partitionLookupSegments(segments: string[]): {
  cveIds: string[];
  threatActorQueries: string[];
  malwareQueries: string[];
  indicatorValues: string[];
} {
  const cveIds: string[] = [];
  const threatActorQueries: string[] = [];
  const malwareQueries: string[] = [];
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
    // Actor designators (APT29, UNC2452, G0016, …) are unambiguous — route them
    // to the actor dossier BEFORE the looser malware heuristic can claim them.
    if (isThreatActorQueryCandidate(trimmed)) {
      threatActorQueries.push(trimmed);
      continue;
    }
    // Freeform name (no dot / multi-word, not an IOC) → candidate malware family;
    // the server confirms it against the ThreatFox catalog.
    if (isMalwareQueryCandidate(trimmed)) {
      malwareQueries.push(trimmed);
      continue;
    }
    indicatorValues.push(trimmed);
  }
  return { cveIds, threatActorQueries, malwareQueries, indicatorValues };
}

/** What a typed query will open — drives the command-palette type badge/icon. */
export type LookupQueryKind = "cve" | "actor" | "malware" | "indicator" | "mixed" | "empty";

/**
 * Classify a raw search query for the palette typeahead. Reuses the same
 * detection precedence as {@link partitionLookupSegments} (CVE → actor → malware
 * → indicator) so the badge matches what Enter actually opens. Mixed input (more
 * than one bucket, e.g. a comma-separated list) reports "mixed".
 */
export function classifyLookupQuery(raw: string): LookupQueryKind {
  const segments = collectLookupSegments(raw);
  if (segments.length === 0) return "empty";
  const { cveIds, threatActorQueries, malwareQueries, indicatorValues } =
    partitionLookupSegments(segments);
  const buckets: LookupQueryKind[] = [
    cveIds.length > 0 ? "cve" : null,
    threatActorQueries.length > 0 ? "actor" : null,
    malwareQueries.length > 0 ? "malware" : null,
    indicatorValues.length > 0 ? "indicator" : null,
  ].filter((b): b is LookupQueryKind => b !== null);
  return buckets.length === 1 ? buckets[0]! : "mixed";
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
