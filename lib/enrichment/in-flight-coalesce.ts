/** Deduplicate concurrent vendor API calls for the same indicator + kind. */

const inFlight = new Map<string, Promise<unknown>>();

export function coalesceInFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;

  const promise = run().finally(() => {
    if (inFlight.get(key) === promise) inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

export function inFlightCoalesceKey(input: {
  kind: string;
  indicatorType: string;
  indicatorValue: string;
  cacheKey: string;
  bypassCache: boolean;
}): string {
  return `${input.kind}:${input.indicatorType}:${input.indicatorValue}:${input.cacheKey}:${input.bypassCache ? "live" : "cache"}`;
}

/** Test helper */
export function clearInFlightCoalesceForTests(): void {
  inFlight.clear();
}

export function inFlightCoalesceCount(): number {
  return inFlight.size;
}
