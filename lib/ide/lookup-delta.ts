// "What changed since last time" — compare a lightweight snapshot of a lookup's
// verdict against the one captured the previous time the analyst viewed it.
// Snapshots are stored client-side (localStorage), so this is per-device and
// needs no schema migration; it answers "did this get worse since I last looked?"

export interface LookupSnapshot {
  score: number | null;
  severity: string | null;
  sources: string[];
  claimCount: number;
  at: string; // ISO timestamp of capture
}

export interface LookupDelta {
  prevAt: string;
  scoreDelta: number;
  severityChange: { from: string; to: string } | null;
  addedSources: string[];
  removedSources: string[];
  claimDelta: number;
}

export function snapshotFromVerdict(input: {
  score: number | null;
  severity: string | null;
  sources: string[];
  claimCount: number;
  at?: string;
}): LookupSnapshot {
  return {
    score: input.score,
    severity: input.severity,
    sources: [...input.sources].sort(),
    claimCount: input.claimCount,
    at: input.at ?? new Date().toISOString(),
  };
}

/** Diff two snapshots. Returns null when nothing an analyst cares about moved. */
export function diffSnapshots(prev: LookupSnapshot, next: LookupSnapshot): LookupDelta | null {
  const prevSet = new Set(prev.sources);
  const nextSet = new Set(next.sources);
  const addedSources = next.sources.filter((s) => !prevSet.has(s));
  const removedSources = prev.sources.filter((s) => !nextSet.has(s));
  const scoreDelta = (next.score ?? 0) - (prev.score ?? 0);
  const severityChange =
    prev.severity !== next.severity && (prev.severity || next.severity)
      ? { from: prev.severity ?? "unknown", to: next.severity ?? "unknown" }
      : null;
  const claimDelta = next.claimCount - prev.claimCount;

  const changed =
    scoreDelta !== 0 ||
    severityChange !== null ||
    addedSources.length > 0 ||
    removedSources.length > 0;
  if (!changed) return null;

  return { prevAt: prev.at, scoreDelta, severityChange, addedSources, removedSources, claimDelta };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Short human phrases summarizing a delta, most significant first. */
export function describeLookupDelta(delta: LookupDelta): string[] {
  const parts: string[] = [];
  if (delta.severityChange) {
    parts.push(
      `Severity ${capitalize(delta.severityChange.from)} → ${capitalize(delta.severityChange.to)}`
    );
  }
  if (delta.scoreDelta !== 0) {
    parts.push(`Score ${delta.scoreDelta > 0 ? "+" : ""}${Math.round(delta.scoreDelta)}`);
  }
  if (delta.addedSources.length > 0) {
    parts.push(
      `+${delta.addedSources.length} source${delta.addedSources.length > 1 ? "s" : ""} (${delta.addedSources.join(
        ", "
      )})`
    );
  }
  if (delta.removedSources.length > 0) {
    parts.push(
      `−${delta.removedSources.length} source${delta.removedSources.length > 1 ? "s" : ""} (${delta.removedSources.join(
        ", "
      )})`
    );
  }
  return parts;
}

const SNAPSHOT_KEY_PREFIX = "vx-lookup-snap:";
/** Cap uncapped snapshot growth so IRE / other localStorage writers keep quota. */
const MAX_LOOKUP_SNAPSHOTS = 40;

export function lookupSnapshotStorageKey(indicatorValue: string): string {
  return `${SNAPSHOT_KEY_PREFIX}${indicatorValue.toLowerCase()}`;
}

function pruneLookupSnapshots(keepKey: string): void {
  if (typeof window === "undefined") return;
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(SNAPSHOT_KEY_PREFIX)) keys.push(key);
  }
  if (keys.length <= MAX_LOOKUP_SNAPSHOTS) return;
  // localStorage has no mtime — drop arbitrary excess keys except the one we just wrote.
  const removable = keys.filter((key) => key !== keepKey);
  const overflow = keys.length - MAX_LOOKUP_SNAPSHOTS;
  for (let i = 0; i < overflow && i < removable.length; i++) {
    window.localStorage.removeItem(removable[i]!);
  }
}

/** Read a prior snapshot from localStorage (safe on server / private mode). */
export function readLookupSnapshot(indicatorValue: string): LookupSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(lookupSnapshotStorageKey(indicatorValue));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LookupSnapshot;
    if (!Array.isArray(parsed.sources)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLookupSnapshot(indicatorValue: string, snapshot: LookupSnapshot): void {
  if (typeof window === "undefined") return;
  const key = lookupSnapshotStorageKey(indicatorValue);
  try {
    window.localStorage.setItem(key, JSON.stringify(snapshot));
    pruneLookupSnapshots(key);
  } catch {
    /* storage full / unavailable — try one prune pass then give up */
    try {
      pruneLookupSnapshots(key);
      window.localStorage.setItem(key, JSON.stringify(snapshot));
    } catch {
      /* deltas are best-effort */
    }
  }
}
