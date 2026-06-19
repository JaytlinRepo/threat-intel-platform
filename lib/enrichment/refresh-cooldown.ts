const DEFAULT_COOLDOWN_HOURS = 24;

export class EnrichmentRefreshCooldownError extends Error {
  readonly nextAvailableAt: Date;

  constructor(nextAvailableAt: Date) {
    super(`Manual refresh available again at ${nextAvailableAt.toISOString()}`);
    this.name = "EnrichmentRefreshCooldownError";
    this.nextAvailableAt = nextAvailableAt;
  }
}

export function manualRefreshCooldownMs(): number {
  const hours = Number(
    process.env.ENRICHMENT_MANUAL_REFRESH_COOLDOWN_HOURS ?? DEFAULT_COOLDOWN_HOURS
  );
  return Math.max(1, hours) * 60 * 60 * 1000;
}

export function nextManualRefreshAt(lastAt: string | Date | undefined | null): Date | null {
  if (!lastAt) return null;
  const last = typeof lastAt === "string" ? new Date(lastAt) : lastAt;
  if (Number.isNaN(last.getTime())) return null;
  return new Date(last.getTime() + manualRefreshCooldownMs());
}

export function canManualRefreshNow(lastAt: string | Date | undefined | null): boolean {
  const next = nextManualRefreshAt(lastAt);
  return !next || next.getTime() <= Date.now();
}

export function assertManualRefreshAllowed(lastAt: string | Date | undefined | null): void {
  const next = nextManualRefreshAt(lastAt);
  if (next && next.getTime() > Date.now()) {
    throw new EnrichmentRefreshCooldownError(next);
  }
}
