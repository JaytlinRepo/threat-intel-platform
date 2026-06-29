import type { Integration, IntegrationKind } from "@/lib/types";
import { isPlatformEnrichmentKind } from "@/lib/integration-catalog";

export const DEFAULT_SCHEDULED_PULL_INTERVAL_SECONDS = 3600;

export function resolvePullIntervalSeconds(input: {
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  fallbackSeconds?: number;
}): number {
  if (input.pullIntervalSeconds && input.pullIntervalSeconds > 0) {
    return input.pullIntervalSeconds;
  }
  if (input.pollIntervalMinutes && input.pollIntervalMinutes > 0) {
    return input.pollIntervalMinutes * 60;
  }
  return input.fallbackSeconds ?? DEFAULT_SCHEDULED_PULL_INTERVAL_SECONDS;
}

export type ScheduledPullDeferReason =
  | "quota_exhausted"
  | "rate_limited"
  | "not_due"
  | "batch_cap";

export interface UsagePolicyLimits {
  /** Skip scheduled pulls when vendor quota is at or above this percent (0–100). */
  quotaDeferPct: number;
  /** Widen pull interval when quota is at or above this percent. */
  quotaSlowdownPct: number;
  /** Block manual pulls when quota is at or above this percent. */
  quotaManualBlockPct: number;
  /** Multiply base interval when in slowdown band. */
  slowdownMultiplier: number;
  /** Max connector syncs per cron tick (global). */
  maxSyncsPerCron: number;
  /** Max connector syncs per tenant per cron tick. */
  maxSyncsPerTenant: number;
  /** Default backoff after rate_limit when vendor omits Retry-After. */
  rateLimitBackoffSeconds: number;
}

const DEFAULT_LIMITS: UsagePolicyLimits = {
  quotaDeferPct: 85,
  quotaSlowdownPct: 70,
  quotaManualBlockPct: 98,
  slowdownMultiplier: 2,
  maxSyncsPerCron: 4,
  maxSyncsPerTenant: 2,
  rateLimitBackoffSeconds: 3600,
};

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parsePct(raw: string | undefined, fallback: number): number {
  const n = Number.parseFloat(raw ?? "");
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

export function readUsagePolicyLimits(): UsagePolicyLimits {
  return {
    quotaDeferPct: parsePct(process.env.CONNECTOR_QUOTA_DEFER_PCT, DEFAULT_LIMITS.quotaDeferPct),
    quotaSlowdownPct: parsePct(
      process.env.CONNECTOR_QUOTA_SLOWDOWN_PCT,
      DEFAULT_LIMITS.quotaSlowdownPct
    ),
    quotaManualBlockPct: parsePct(
      process.env.CONNECTOR_QUOTA_MANUAL_BLOCK_PCT,
      DEFAULT_LIMITS.quotaManualBlockPct
    ),
    slowdownMultiplier: parsePositiveInt(
      process.env.CONNECTOR_SLOWDOWN_MULTIPLIER,
      DEFAULT_LIMITS.slowdownMultiplier
    ),
    maxSyncsPerCron: parsePositiveInt(
      process.env.CONNECTOR_MAX_SYNCS_PER_CRON,
      DEFAULT_LIMITS.maxSyncsPerCron
    ),
    maxSyncsPerTenant: parsePositiveInt(
      process.env.CONNECTOR_MAX_SYNCS_PER_TENANT,
      DEFAULT_LIMITS.maxSyncsPerTenant
    ),
    rateLimitBackoffSeconds: parsePositiveInt(
      process.env.CONNECTOR_RATE_LIMIT_BACKOFF_SECONDS,
      DEFAULT_LIMITS.rateLimitBackoffSeconds
    ),
  };
}

export function quotaUsedAsPercent(quotaUsedPct?: number): number | undefined {
  if (quotaUsedPct === undefined || quotaUsedPct === null) return undefined;
  if (!Number.isFinite(quotaUsedPct)) return undefined;
  return quotaUsedPct <= 1 ? quotaUsedPct * 100 : quotaUsedPct;
}

export function effectivePullIntervalSeconds(input: {
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  quotaUsedPct?: number;
  fallbackSeconds?: number;
  limits?: UsagePolicyLimits;
}): number {
  const limits = input.limits ?? readUsagePolicyLimits();
  const base = resolvePullIntervalSeconds({
    pullIntervalSeconds: input.pullIntervalSeconds,
    pollIntervalMinutes: input.pollIntervalMinutes,
    fallbackSeconds: input.fallbackSeconds,
  });
  const quotaPct = quotaUsedAsPercent(input.quotaUsedPct);
  if (quotaPct !== undefined && quotaPct >= limits.quotaSlowdownPct) {
    return base * limits.slowdownMultiplier;
  }
  return base;
}

export function isBeforeNextPullAfter(nowMs: number, nextPullAfter?: string): boolean {
  if (!nextPullAfter) return false;
  const next = Date.parse(nextPullAfter);
  if (Number.isNaN(next)) return false;
  return nowMs < next;
}

/** Time-based due check with quota-aware interval widening and explicit backoff. */
export function isIntegrationDueForScheduledPull(input: {
  nowMs: number;
  lastPullAt?: string;
  nextPullAfter?: string;
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  quotaUsedPct?: number;
  fallbackSeconds?: number;
  limits?: UsagePolicyLimits;
}): boolean {
  if (isBeforeNextPullAfter(input.nowMs, input.nextPullAfter)) return false;
  if (!input.lastPullAt) return true;
  const last = Date.parse(input.lastPullAt);
  if (Number.isNaN(last)) return true;
  const intervalMs =
    effectivePullIntervalSeconds(input) * 1000;
  return input.nowMs >= last + intervalMs;
}

export function shouldDeferScheduledPull(input: {
  quotaUsedPct?: number;
  limits?: UsagePolicyLimits;
}): { defer: boolean; reason?: ScheduledPullDeferReason; message?: string } {
  const limits = input.limits ?? readUsagePolicyLimits();
  const quotaPct = quotaUsedAsPercent(input.quotaUsedPct);
  if (quotaPct !== undefined && quotaPct >= limits.quotaDeferPct) {
    return {
      defer: true,
      reason: "quota_exhausted",
      message: `Vendor quota is ${Math.round(quotaPct)}% used — scheduled sync deferred to protect your allocation.`,
    };
  }
  return { defer: false };
}

export function shouldBlockManualPull(input: {
  quotaUsedPct?: number;
  limits?: UsagePolicyLimits;
}): { block: boolean; message?: string } {
  const limits = input.limits ?? readUsagePolicyLimits();
  const quotaPct = quotaUsedAsPercent(input.quotaUsedPct);
  if (quotaPct !== undefined && quotaPct >= limits.quotaManualBlockPct) {
    return {
      block: true,
      message: `Vendor quota is ${Math.round(quotaPct)}% used — sync paused until quota resets.`,
    };
  }
  return { block: false };
}

export function computeNextPullAfter(input: {
  nowMs: number;
  outcome: "success" | "partial" | "failure";
  errorKind?: string;
  retryAfterSeconds?: number;
  quotaUsedPct?: number;
  pullIntervalSeconds?: number;
  pollIntervalMinutes?: number;
  limits?: UsagePolicyLimits;
}): string | undefined {
  const limits = input.limits ?? readUsagePolicyLimits();
  const quotaPct = quotaUsedAsPercent(input.quotaUsedPct);

  if (input.outcome === "failure" && input.errorKind === "rate_limit") {
    const backoffSeconds = input.retryAfterSeconds ?? limits.rateLimitBackoffSeconds;
    return new Date(input.nowMs + backoffSeconds * 1000).toISOString();
  }

  if (quotaPct !== undefined && quotaPct >= limits.quotaDeferPct) {
    const interval = effectivePullIntervalSeconds({
      pullIntervalSeconds: input.pullIntervalSeconds,
      pollIntervalMinutes: input.pollIntervalMinutes,
      quotaUsedPct: input.quotaUsedPct,
      limits,
    });
    return new Date(input.nowMs + interval * 1000).toISOString();
  }

  if (input.outcome === "failure" && input.errorKind === "auth") {
    return new Date(input.nowMs + 6 * 3600 * 1000).toISOString();
  }

  return undefined;
}

export function scheduledPullDeferMessage(reason: ScheduledPullDeferReason): string {
  switch (reason) {
    case "quota_exhausted":
      return "Scheduled sync deferred — vendor quota is high.";
    case "rate_limited":
      return "Scheduled sync deferred — waiting for vendor rate limit to clear.";
    case "not_due":
      return "Not due for sync yet.";
    case "batch_cap":
      return "Scheduled sync deferred — cron batch limit reached.";
    default:
      return "Scheduled sync deferred.";
  }
}

export interface ScheduledSyncCandidate {
  tenantId: string;
  integration: Integration;
}

/** Lower quota pressure and older last pull first — budget-friendly ordering. */
export function prioritizeScheduledSyncCandidates<T extends ScheduledSyncCandidate>(
  rows: T[]
): T[] {
  return [...rows].sort((a, b) => {
    const quotaA = quotaUsedAsPercent(a.integration.quotaUsedPct) ?? 0;
    const quotaB = quotaUsedAsPercent(b.integration.quotaUsedPct) ?? 0;
    if (quotaA !== quotaB) return quotaA - quotaB;
    const lastA = a.integration.lastPullAt ? Date.parse(a.integration.lastPullAt) : 0;
    const lastB = b.integration.lastPullAt ? Date.parse(b.integration.lastPullAt) : 0;
    return lastA - lastB;
  });
}

export function selectScheduledSyncBatch<T extends ScheduledSyncCandidate>(
  rows: T[],
  limits: UsagePolicyLimits = readUsagePolicyLimits()
): { selected: T[]; deferred: number } {
  const prioritized = prioritizeScheduledSyncCandidates(rows);
  const selected: T[] = [];
  const perTenant = new Map<string, number>();

  for (const row of prioritized) {
    if (selected.length >= limits.maxSyncsPerCron) break;
    const tenantCount = perTenant.get(row.tenantId) ?? 0;
    if (tenantCount >= limits.maxSyncsPerTenant) continue;
    selected.push(row);
    perTenant.set(row.tenantId, tenantCount + 1);
  }

  return { selected, deferred: prioritized.length - selected.length };
}
